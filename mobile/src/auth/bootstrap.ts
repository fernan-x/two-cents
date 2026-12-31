import { Me, type SessionEndReason, Tokens } from '@two-cents/shared/contracts';
import { shouldLock } from '@two-cents/shared/domain';
import { z } from 'zod';

import { ApiError, apiRequest } from './api-client';
import { secureStorage } from './secure-storage';
import { tokenStore } from './token-store';

const RefreshResponse = z.object({ tokens: Tokens });

let inFlight: Promise<boolean> | null = null;

/**
 * Exchanges the stored refresh token for a new pair (single flight: concurrent callers share one call).
 * Returns false when there is no session to refresh. Throws ApiError SESSION_ENDED when the server ended it.
 */
export function refreshTokens(): Promise<boolean> {
  inFlight ??= (async () => {
    try {
      const refreshToken = await secureStorage.getRefreshToken();
      if (!refreshToken) return false;
      const { tokens } = await apiRequest('POST', '/v1/auth/refresh', {
        body: { refreshToken },
        schema: RefreshResponse,
        auth: false,
      });
      // Signed out, or signed in as someone else, while the request was on its way.
      if ((await secureStorage.getRefreshToken()) !== refreshToken) return false;
      tokenStore.set(tokens.accessToken);
      await secureStorage.setRefreshToken(tokens.refreshToken);
      return true;
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
}

/** The server said this session is over; anything else (network, server failure) says nothing about it. */
const sessionIsOver = (error: unknown): error is ApiError =>
  error instanceof ApiError && (error.code === 'SESSION_ENDED' || error.code === 'UNAUTHENTICATED');

/**
 * The refresher used by every API call. Signs out only when the session is over; a network failure
 * is thrown as it is, so the call fails like any call without network (spec 005 R5).
 */
export async function renewSession(signOut: (reason: SessionEndReason) => Promise<void>): Promise<boolean> {
  try {
    return await refreshTokens();
  } catch (error) {
    if (!sessionIsOver(error)) throw error;
    await signOut(error.details.reason ?? 'expired');
    return false;
  }
}

export interface StartHandlers {
  /** Open the app; `locked` when the app lock must show first. */
  signedIn(me: Me, options: { locked: boolean }): void;
  /** A fresher profile, after the app opened from the saved one. */
  updated(me: Me): void;
  signedOut(): void;
  ended(reason: SessionEndReason | undefined): void;
  /** A session exists, but nothing is saved to open with and the server cannot be reached. */
  unreachable(): void;
}

/**
 * Cold start (spec US2, spec 005 R5): with a session and a saved profile the app opens at once, then
 * the session and the profile are renewed. Being offline is never being signed out.
 */
export async function startSession(on: StartHandlers): Promise<void> {
  if (!(await secureStorage.getRefreshToken())) return on.signedOut();
  const [saved, settings] = await Promise.all([secureStorage.getMe(), secureStorage.getLockSettings()]);
  const options = { locked: shouldLock({ coldStart: true, backgroundedAt: null, now: new Date(), settings }) };
  if (saved) on.signedIn(saved, options);
  try {
    if (!(await refreshTokens())) return saved ? undefined : on.signedOut();
    const me = await apiRequest('GET', '/v1/me', { schema: Me });
    if (!(await secureStorage.getRefreshToken())) return; // signed out meanwhile
    await secureStorage.setMe(me);
    if (saved) on.updated(me);
    else on.signedIn(me, options);
  } catch (error) {
    if (sessionIsOver(error)) on.ended(error.details.reason);
    else if (!saved) on.unreachable();
  }
}
