import type { Me } from '@two-cents/shared/contracts';

import { setRefresher } from './api-client';
import { renewSession, startSession } from './bootstrap';
import { secureStorage } from './secure-storage';
import { tokenStore } from './token-store';

jest.mock('expo-secure-store', () => {
  const store = new Map<string, string>();
  return {
    AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 1,
    getItemAsync: async (k: string) => store.get(k) ?? null,
    setItemAsync: async (k: string, v: string) => void store.set(k, v),
    deleteItemAsync: async (k: string) => void store.delete(k),
  };
});

const me: Me = {
  id: '00000000-0000-7000-8000-000000000001',
  email: 'maelle@example.com',
  emailConfirmed: true,
  firstName: 'Maëlle',
  avatarKey: 'initials',
  colorKey: 'blue',
  locale: 'fr',
  currency: 'EUR',
  signInMethods: ['password'],
  status: 'active',
  deletionScheduledAt: null,
  hasBudget: true,
};
const tokens = {
  accessToken: 'access-1',
  accessTokenExpiresAt: '2026-11-12T10:15:00.000Z',
  refreshToken: 'refresh-2',
};
const json = (status: number, body: unknown) =>
  ({ ok: status < 400, status, json: async () => body, clone() { return this; } }) as unknown as Response;

const handlers = () => ({ signedIn: jest.fn(), updated: jest.fn(), signedOut: jest.fn(), ended: jest.fn(), unreachable: jest.fn() });

describe('startSession (research R5)', () => {
  const fetchMock = jest.fn();
  beforeEach(async () => {
    globalThis.fetch = fetchMock;
    fetchMock.mockReset();
    setRefresher(null);
    tokenStore.set(null);
    await secureStorage.setRefreshToken('refresh-1');
    await secureStorage.setMe(me);
    await secureStorage.clearLockSettings();
  });

  it('opens from the saved profile before any network answer, then refreshes it', async () => {
    let answer: (r: Response) => void = () => undefined;
    fetchMock.mockReturnValueOnce(new Promise((r) => (answer = r)));
    fetchMock.mockResolvedValueOnce(json(200, { ...me, firstName: 'Maë' }));
    const h = handlers();
    const done = startSession(h);
    await new Promise((r) => setTimeout(r, 0));
    expect(h.signedIn.mock.calls).toEqual([[me, { locked: false }]]);
    answer(json(200, { tokens }));
    await done;
    expect(h.updated.mock.calls).toEqual([[{ ...me, firstName: 'Maë' }]]);
    expect(h.signedIn).toHaveBeenCalledTimes(1);
    expect(await secureStorage.getMe()).toMatchObject({ firstName: 'Maë' });
  });

  it('stays signed in when the network or the server fails', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('offline'));
    const offline = handlers();
    await startSession(offline);
    fetchMock.mockResolvedValueOnce(json(500, {}));
    const down = handlers();
    await startSession(down);
    for (const h of [offline, down]) {
      expect(h.signedIn).toHaveBeenCalledTimes(1);
      expect(h.signedOut).not.toHaveBeenCalled();
      expect(h.ended).not.toHaveBeenCalled();
      expect(h.unreachable).not.toHaveBeenCalled();
    }
    expect(await secureStorage.getRefreshToken()).toBe('refresh-1');
  });

  it('says the connection is needed when nothing is saved, without signing out', async () => {
    await secureStorage.clearMe();
    fetchMock.mockRejectedValueOnce(new TypeError('offline'));
    const h = handlers();
    await startSession(h);
    expect(h.unreachable).toHaveBeenCalledTimes(1);
    expect(h.signedOut).not.toHaveBeenCalled();
  });

  it('ends the session when the server ended it', async () => {
    fetchMock.mockResolvedValueOnce(json(401, { error: 'SESSION_ENDED', reason: 'revoked_by_user' }));
    const h = handlers();
    await startSession(h);
    expect(h.ended).toHaveBeenCalledWith('revoked_by_user');
  });

  it('is signed out without a refresh token, whatever is saved', async () => {
    await secureStorage.clearRefreshToken();
    const h = handlers();
    await startSession(h);
    expect(h.signedOut).toHaveBeenCalledTimes(1);
    expect(h.signedIn).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('opens locked when the app lock is on, so no figure flashes', async () => {
    await secureStorage.setLockSettings({ biometricEnabled: true, requireOnEveryOpen: true });
    fetchMock.mockRejectedValueOnce(new TypeError('offline'));
    const h = handlers();
    await startSession(h);
    expect(h.signedIn).toHaveBeenCalledWith(me, { locked: true });
  });

  it('ignores an unreadable saved profile', async () => {
    await secureStorage.setMe({ ...me, email: 3 } as never);
    expect(await secureStorage.getMe()).toBeNull();
  });
});

describe('renewSession', () => {
  const fetchMock = jest.fn();
  beforeEach(async () => {
    globalThis.fetch = fetchMock;
    fetchMock.mockReset();
    await secureStorage.setRefreshToken('refresh-1');
  });

  it('signs out only when the session is over, never because of the network', async () => {
    const signOut = jest.fn(async () => undefined);
    fetchMock.mockRejectedValueOnce(new TypeError('offline'));
    await expect(renewSession(signOut)).rejects.toMatchObject({ code: 'NETWORK' });
    expect(signOut).not.toHaveBeenCalled();
    fetchMock.mockResolvedValueOnce(json(401, { error: 'SESSION_ENDED' }));
    await expect(renewSession(signOut)).resolves.toBe(false);
    expect(signOut).toHaveBeenCalledTimes(1);
  });
});
