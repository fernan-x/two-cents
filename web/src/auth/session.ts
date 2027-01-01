import { Me, type SessionEndReason, type WebAuthResult, WebRefreshResponse } from '@two-cents/shared/contracts';

import { forgetNotifications } from '@/features/notifications/browser';
import { appState } from '@/storage/app-state';
import { storage } from '@/storage/db';
import { eraseEverything, eraseSession } from '@/storage/erase';
import { stopSavingQueries } from '@/storage/saved-queries';

import { ApiError, apiRequest, setRefresher, setSessionEndedHandler } from './api-client';
import { exclusively, onTabMessage, tellTabs } from './tabs';
import { tokenStore } from './token-store';

/**
 * The browser's session (research R6). The refresh token is in a cookie this code cannot read, so
 * only the server knows whether a session exists; a saved profile is the hint to open at once.
 * Being offline is never being signed out.
 */
export interface SessionListener {
  /** Open the app. */
  signedIn(me: Me): void | Promise<void>;
  /** A fresher profile, after the app opened from the saved one. */
  updated(me: Me): void;
  /** Without a reason on a first visit. Everything in memory must go. */
  signedOut(reason?: SessionEndReason): void;
  /** Nothing is saved to open with and the server cannot be reached. */
  unreachable(): void;
}

let listener: SessionListener | null = null;
/** Changes at each sign-in and sign-out, so a late answer never applies to another session. */
let epoch = 0;
let inFlight: Promise<boolean> | null = null;

/** The server said this session is over; anything else (network, server failure) says nothing about it. */
const sessionIsOver = (error: unknown): error is ApiError =>
  error instanceof ApiError && (error.code === 'SESSION_ENDED' || error.code === 'UNAUTHENTICATED');

/**
 * Asks for a new access token: one request at a time in this tab, and one tab at a time. Returns
 * false when this tab has no session to refresh any more.
 */
export function refreshTokens(): Promise<boolean> {
  inFlight ??= refresh().finally(() => {
    inFlight = null;
  });
  return inFlight;
}

async function refresh(): Promise<boolean> {
  const before = tokenStore.get();
  const started = epoch;
  return exclusively('tc-refresh', async () => {
    // Another tab refreshed while this one waited: its message may still be on its way.
    await new Promise((r) => setTimeout(r, 20));
    if (epoch !== started) return tokenStore.get() !== null;
    if (tokenStore.get() && tokenStore.get() !== before) return true;
    if (await appState.isSignOutPending()) return false;
    const { tokens } = await apiRequest('POST', '/v1/auth/web/refresh', { schema: WebRefreshResponse, auth: false });
    if (epoch !== started) return tokenStore.get() !== null;
    tokenStore.set(tokens.accessToken);
    tellTabs({ type: 'token', token: tokens.accessToken, userId: (await appState.getMe())?.id ?? null });
    return true;
  });
}

/** Ends this tab's session: nothing of the member stays in memory or, for the saved figures, in the browser. */
async function end(reason: SessionEndReason): Promise<void> {
  epoch += 1;
  tokenStore.set(null);
  await stopSavingQueries();
  await eraseSession(await storage());
  tellTabs({ type: 'signed-out', reason });
  listener?.signedOut(reason);
}

/** Used by every API call. Ends the session only when it is over; a network failure is thrown as it is. */
async function renew(): Promise<boolean> {
  const started = epoch;
  try {
    return await refreshTokens();
  } catch (error) {
    if (!sessionIsOver(error)) throw error;
    // Without a saved profile this is a visitor, e.g. reading an invitation.
    if (epoch === started && (await appState.getMe())) await end(error.details.reason ?? 'expired');
    return false;
  }
}

/** Cold start: with a saved profile the app opens at once, then the session and the profile are renewed. */
export async function startSession(): Promise<void> {
  if (await appState.isSignOutPending()) {
    void finishSignOut();
    return listener?.signedOut();
  }
  const saved = await appState.getMe();
  if (saved) void listener?.signedIn(saved);
  const started = epoch;
  try {
    if (!(await refreshTokens())) return saved ? undefined : listener?.signedOut();
    const me = await apiRequest('GET', '/v1/me', { schema: Me });
    if (epoch !== started) return; // signed out meanwhile
    await appState.setMe(me);
    if (saved) listener?.updated(me);
    else void listener?.signedIn(me);
  } catch (error) {
    if (epoch !== started) return;
    if (sessionIsOver(error)) {
      if (saved) await end(error.details.reason ?? 'expired');
      else listener?.signedOut(error.details.reason);
    } else if (!saved) listener?.unreachable();
  }
}

/** Asked before someone signs in over another member's unsent expenses (FR-042). */
let mayErase: (count: number) => Promise<boolean> = async () => false;
export function setEraseQuestion(ask: typeof mayErase): void {
  mayErase = ask;
}

/** Stores the session after a sign-up, a sign-in or an account link. The cookie is already set. */
export async function acceptAuthResult(result: WebAuthResult): Promise<void> {
  const { outbox } = await storage();
  const others = (await outbox.all()).filter((r) => r.userId !== result.me.id);
  if (others.length) {
    if (!(await mayErase(others.length))) {
      // Not signed in after all; the other member's expenses stay.
      await appState.setSignOutPending(true);
      await finishSignOut();
      return;
    }
    for (const r of others) await outbox.delete(r.seq);
  }
  epoch += 1;
  tokenStore.set(result.tokens.accessToken);
  await appState.setSignOutPending(false);
  await appState.setMe(result.me);
  tellTabs({ type: 'token', token: result.tokens.accessToken, userId: result.me.id });
  await listener?.signedIn(result.me);
}

/**
 * Signs out at once, online or not. Page code cannot delete the cookie: without network, a mark is
 * kept, the session is never restored, and the server is told later.
 */
export async function signOut(): Promise<void> {
  epoch += 1;
  tokenStore.set(null);
  await stopSavingQueries();
  // Not awaited: signing out never waits for the browser's push service.
  void forgetNotifications();
  await eraseEverything(await storage());
  await appState.setSignOutPending(true);
  tellTabs({ type: 'signed-out', reason: 'logout' });
  await finishSignOut();
  listener?.signedOut('logout');
}

/** Tells the server about a sign-out, if it does not know yet. Answers whether that is done. */
export async function finishSignOut(): Promise<boolean> {
  try {
    // After any refresh on its way, so the cookie that ends is the last one.
    await exclusively('tc-refresh', async () => {
      if (!(await appState.isSignOutPending())) return;
      await apiRequest('POST', '/v1/auth/web/logout', { auth: false });
      await appState.setSignOutPending(false);
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Forgets the session without telling the server, which has already ended them all. After a new
 * password, unsent expenses wait for the same member; after an account deletion nothing stays.
 */
export async function forgetSession(reason: SessionEndReason): Promise<void> {
  await stopSavingQueries();
  if (reason === 'account_deletion') {
    void forgetNotifications();
    await eraseEverything(await storage());
  }
  await end(reason);
}

/** Plugs the session into the API client and the other tabs. Returns how to unplug it. */
export function connectSession(on: SessionListener): () => void {
  listener = on;
  setRefresher(renew);
  setSessionEndedHandler((reason) => void end(reason ?? 'expired'));
  const stopListening = onTabMessage((message) => {
    if (message.type === 'token') {
      const signedOut = tokenStore.get() === null;
      tokenStore.set(message.token);
      // Signed in from another tab, maybe as someone else: show that member.
      void appState.getMe().then((me) => {
        if (me && (signedOut || me.id !== message.userId)) void listener?.signedIn(me);
      });
    } else if (message.type === 'signed-out') {
      epoch += 1;
      tokenStore.set(null);
      // This tab may have saved a figure between the other tab's erasure and its message.
      void stopSavingQueries()
        .then(storage)
        .then((db) => db.queries.clear());
      listener?.signedOut(message.reason as SessionEndReason | undefined);
    }
  });
  const online = () => void finishSignOut();
  window.addEventListener('online', online);
  return () => {
    stopListening();
    window.removeEventListener('online', online);
    setRefresher(null);
    setSessionEndedHandler(null);
    listener = null;
  };
}
