import type { Me, SessionEndReason } from '@two-cents/shared/contracts';
import { IDBFactory } from 'fake-indexeddb';

import { me } from '../../test/fixtures';

const ok = (body: unknown, status = 200) => new Response(status === 204 ? null : JSON.stringify(body), { status });
const tokens = (n: number) => ({ tokens: { accessToken: `access-${n}`, accessTokenExpiresAt: '2026-11-12T10:15:00.000Z' } });
const settle = () => new Promise((r) => setTimeout(r, 20));

const fetchMock = vi.fn<(path: string, init: RequestInit) => Promise<Response>>();
const calls = (path: string) => fetchMock.mock.calls.filter(([p]) => p === path);

/** A fresh copy of the modules is another tab: same browser storage, locks and channel, other memory. */
async function openTab() {
  vi.resetModules();
  const session = await import('./session');
  const { tokenStore } = await import('./token-store');
  const { appState } = await import('@/storage/app-state');
  const { apiRequest } = await import('./api-client');
  const on = {
    signedIn: vi.fn<(me: Me) => void>(),
    updated: vi.fn<(me: Me) => void>(),
    signedOut: vi.fn<(reason?: SessionEndReason) => void>(),
    unreachable: vi.fn(),
  };
  session.connectSession(on);
  return { ...session, tokenStore, appState, apiRequest, on };
}

beforeEach(() => {
  Object.defineProperty(globalThis, 'indexedDB', { value: new IDBFactory(), configurable: true, writable: true });
  globalThis.fetch = fetchMock as never;
  fetchMock.mockReset();
});

describe('startSession (spec 005 R5, research R6)', () => {
  it('opens from the saved profile before any network answer, then refreshes it', async () => {
    const tab = await openTab();
    await tab.appState.setMe(me);
    let answer: (r: Response) => void = () => undefined;
    fetchMock.mockReturnValueOnce(new Promise((r) => (answer = r)));
    fetchMock.mockResolvedValueOnce(ok({ ...me, firstName: 'Maë' }));
    const done = tab.startSession();
    await settle();
    expect(tab.on.signedIn.mock.calls).toEqual([[me]]);
    answer(ok(tokens(1)));
    await done;
    expect(tab.on.updated.mock.calls).toEqual([[{ ...me, firstName: 'Maë' }]]);
    expect(await tab.appState.getMe()).toMatchObject({ firstName: 'Maë' });
    expect(tab.tokenStore.get()).toBe('access-1');
  });

  it('never saves a token', async () => {
    const tab = await openTab();
    fetchMock.mockResolvedValueOnce(ok(tokens(1))).mockResolvedValueOnce(ok(me));
    await tab.startSession();
    const { storage } = await import('@/storage/db');
    const db = await storage();
    const saved = JSON.stringify([await db.app.get('me'), await db.queries.all(), await db.outbox.all(), { ...localStorage }, { ...sessionStorage }]);
    expect(saved).not.toContain('access-1');
  });

  it('stays signed in when the network or the server fails', async () => {
    const tab = await openTab();
    await tab.appState.setMe(me);
    fetchMock.mockRejectedValueOnce(new TypeError('offline'));
    await tab.startSession();
    fetchMock.mockResolvedValueOnce(ok({}, 500));
    await tab.startSession();
    expect(tab.on.signedIn).toHaveBeenCalledTimes(2);
    expect(tab.on.signedOut).not.toHaveBeenCalled();
    expect(tab.on.unreachable).not.toHaveBeenCalled();
  });

  it('says the connection is needed when nothing is saved, without signing out', async () => {
    const tab = await openTab();
    fetchMock.mockRejectedValueOnce(new TypeError('offline'));
    await tab.startSession();
    expect(tab.on.unreachable).toHaveBeenCalledTimes(1);
    expect(tab.on.signedOut).not.toHaveBeenCalled();
  });

  it('is simply signed out on a first visit', async () => {
    const tab = await openTab();
    fetchMock.mockResolvedValueOnce(ok({ error: 'UNAUTHENTICATED' }, 401));
    await tab.startSession();
    expect(tab.on.signedOut.mock.calls).toEqual([[undefined]]);
  });

  it('ends with the reason given by the server, in every tab, and keeps unsent expenses', async () => {
    const other = await openTab();
    const tab = await openTab();
    await tab.appState.setMe(me);
    const { storage } = await import('@/storage/db');
    await (await storage()).outbox.add({ format: 1, userId: me.id, budgetId: 'b', scope: 't', kind: 'create', payload: {}, state: 'waiting', attempts: 0 });
    fetchMock.mockResolvedValueOnce(ok({ error: 'SESSION_ENDED', reason: 'revoked_by_user' }, 401));
    await tab.startSession();
    await settle();
    expect(tab.on.signedOut).toHaveBeenCalledWith('revoked_by_user');
    expect(other.on.signedOut).toHaveBeenCalledWith('revoked_by_user');
    expect(await tab.appState.getMe()).toBeNull();
    expect(await (await storage()).outbox.all()).toHaveLength(1);
  });

  it('says "expired" when the browser has lost the cookie of a saved session', async () => {
    const tab = await openTab();
    await tab.appState.setMe(me);
    fetchMock.mockResolvedValueOnce(ok({ error: 'UNAUTHENTICATED' }, 401));
    await tab.startSession();
    expect(tab.on.signedOut).toHaveBeenCalledWith('expired');
  });
});

describe('several tabs', () => {
  it('refreshes once when they all find the token expired', async () => {
    const tabs = [await openTab(), await openTab(), await openTab()];
    tabs.forEach((t) => t.tokenStore.set('old'));
    let n = 0;
    fetchMock.mockImplementation(async (path, init) => {
      if (path === '/v1/auth/web/refresh') return ok(tokens(++n));
      return (init.headers as Record<string, string>).Authorization === 'Bearer old' ? ok({ error: 'UNAUTHENTICATED' }, 401) : ok({}, 204);
    });
    await Promise.all(tabs.flatMap((t) => [t.apiRequest('GET', '/v1/a'), t.apiRequest('GET', '/v1/b')]));
    expect(calls('/v1/auth/web/refresh')).toHaveLength(1);
    expect(tabs.map((t) => t.tokenStore.get())).toEqual(['access-1', 'access-1', 'access-1']);
  });

  it('signs the others in and out', async () => {
    const other = await openTab();
    const tab = await openTab();
    await tab.acceptAuthResult({ ...tokens(5), me });
    await settle();
    expect(other.tokenStore.get()).toBe('access-5');
    expect(other.on.signedIn).toHaveBeenCalledWith(me);
    fetchMock.mockResolvedValueOnce(ok(null, 204));
    await tab.signOut();
    await settle();
    expect(other.tokenStore.get()).toBeNull();
    expect(other.on.signedOut).toHaveBeenCalled();
  });
});

describe('signOut', () => {
  it('ends the session on the server with the cookie, and erases everything', async () => {
    const tab = await openTab();
    await tab.acceptAuthResult({ ...tokens(1), me });
    fetchMock.mockResolvedValueOnce(ok(null, 204));
    await tab.signOut();
    expect(fetchMock.mock.calls[0][0]).toBe('/v1/auth/web/logout');
    expect(await tab.appState.getMe()).toBeNull();
    expect(await tab.appState.isSignOutPending()).toBe(false);
    expect(tab.on.signedOut).toHaveBeenCalledWith('logout');
  });

  it('offline: signs out at once, never comes back, and ends the session when the network returns', async () => {
    const tab = await openTab();
    await tab.acceptAuthResult({ ...tokens(1), me });
    fetchMock.mockRejectedValue(new TypeError('offline'));
    await tab.signOut();
    expect(tab.on.signedOut).toHaveBeenCalledWith('logout');
    expect(await tab.appState.isSignOutPending()).toBe(true);

    const reopened = await openTab();
    await reopened.startSession();
    expect(calls('/v1/auth/web/refresh')).toHaveLength(0);
    expect(reopened.on.signedOut).toHaveBeenCalled();
    expect(reopened.on.signedIn).not.toHaveBeenCalled();

    fetchMock.mockReset();
    fetchMock.mockResolvedValueOnce(ok(null, 204));
    window.dispatchEvent(new Event('online'));
    await settle();
    expect(calls('/v1/auth/web/logout').length).toBeGreaterThan(0);
    expect(await reopened.appState.isSignOutPending()).toBe(false);
  });

  it('is not undone by a refresh still on its way', async () => {
    const tab = await openTab();
    await tab.acceptAuthResult({ ...tokens(1), me });
    let answer: (r: Response) => void = () => undefined;
    fetchMock.mockImplementation((path) => (path === '/v1/auth/web/refresh' ? new Promise((r) => (answer = r)) : Promise.resolve(ok(null, 204))));
    const refreshing = tab.refreshTokens();
    await settle();
    const leaving = tab.signOut();
    answer(ok(tokens(2)));
    await Promise.all([refreshing, leaving]);
    expect(tab.tokenStore.get()).toBeNull();
    expect(await tab.appState.getMe()).toBeNull();
  });
});
