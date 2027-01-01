import { z } from 'zod';

import { ApiError, apiConditionalGet, apiRequest, setRefresher } from './api-client';
import { tokenStore } from './token-store';

const withEtag = (status: number, body: unknown, etag: string | null) =>
  ({
    ok: status < 400 && status !== 304,
    status,
    json: async () => body,
    headers: { get: (name: string) => (name.toLowerCase() === 'etag' ? etag : null) },
    clone() {
      return this;
    },
  }) as unknown as Response;

const json = (status: number, body: unknown) =>
  ({ ok: status < 400, status, json: async () => body, clone() { return this; } }) as unknown as Response;

describe('apiRequest', () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    globalThis.fetch = fetchMock;
    fetchMock.mockReset();
    tokenStore.set('access-1');
    setRefresher(null);
  });

  it('sends the bearer token and parses with the schema', async () => {
    fetchMock.mockResolvedValue(json(200, { ok: true }));
    const result = await apiRequest('GET', '/v1/me', { schema: z.object({ ok: z.boolean() }) });
    expect(result).toEqual({ ok: true });
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe('Bearer access-1');
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ cache: 'no-store', credentials: 'same-origin' });
    expect(fetchMock.mock.calls[0][1].headers['X-Two-Cents-Client']).toBe('web');
  });

  it('turns error bodies into ApiError with the contract code', async () => {
    fetchMock.mockResolvedValue(json(423, { error: 'ACCOUNT_LOCKED', retryAfterSeconds: 900 }));
    await expect(apiRequest('POST', '/v1/auth/login', { body: {}, auth: false })).rejects.toMatchObject({
      code: 'ACCOUNT_LOCKED',
      status: 423,
      details: { retryAfterSeconds: 900 },
    });
  });

  it('reports NETWORK when the server is unreachable', async () => {
    fetchMock.mockRejectedValue(new TypeError('Network request failed'));
    await expect(apiRequest('GET', '/v1/me')).rejects.toEqual(new ApiError('NETWORK', 0));
  });

  it('refreshes once on an expired access token, then retries', async () => {
    fetchMock
      .mockResolvedValueOnce(json(401, { error: 'UNAUTHENTICATED' }))
      .mockResolvedValueOnce(json(200, { ok: true }));
    const refresher = vi.fn(async () => {
      tokenStore.set('access-2');
      return true;
    });
    setRefresher(refresher);
    await apiRequest('GET', '/v1/me', { schema: z.object({ ok: z.boolean() }) });
    expect(refresher).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe('Bearer access-2');
  });

  it('waits for the first refresh instead of leaving without a token (spec 005 R5)', async () => {
    tokenStore.set(null);
    fetchMock.mockImplementation(async () => json(200, { ok: true }));
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => (release = r));
    let inFlight: Promise<boolean> | null = null;
    const refresh = vi.fn(async () => {
      await gate;
      tokenStore.set('access-9');
      return true;
    });
    // Single flight, like refreshTokens().
    setRefresher(() => (inFlight ??= refresh()));
    const both = Promise.all([apiRequest('GET', '/v1/a'), apiRequest('GET', '/v1/b')]);
    await new Promise((r) => setTimeout(r, 0));
    expect(fetchMock).not.toHaveBeenCalled();
    release();
    await both;
    expect(refresh).toHaveBeenCalledTimes(1);
    for (const [, init] of fetchMock.mock.calls) expect(init.headers.Authorization).toBe('Bearer access-9');
  });

  it('fails like a network error when the refresh cannot reach the server', async () => {
    tokenStore.set(null);
    setRefresher(() => Promise.reject(new ApiError('NETWORK', 0)));
    await expect(apiRequest('GET', '/v1/a')).rejects.toMatchObject({ code: 'NETWORK' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  describe('apiConditionalGet (spec 003 research R4)', () => {
    const schema = z.object({ v: z.number() });

    it('sends If-None-Match and returns the body with the new ETag', async () => {
      fetchMock.mockResolvedValue(withEtag(200, { v: 2 }, '"2"'));
      const result = await apiConditionalGet('/v1/x', schema, '"1"');
      expect(fetchMock.mock.calls[0][1].headers['If-None-Match']).toBe('"1"');
      expect(result).toEqual({ notModified: false, etag: '"2"', data: { v: 2 } });
    });

    it('reports notModified on 304 without throwing', async () => {
      fetchMock.mockResolvedValue(withEtag(304, null, '"1"'));
      await expect(apiConditionalGet('/v1/x', schema, '"1"')).resolves.toEqual({ notModified: true, etag: '"1"' });
    });

    it('sends no If-None-Match on the first load', async () => {
      fetchMock.mockResolvedValue(withEtag(200, { v: 1 }, '"1"'));
      await apiConditionalGet('/v1/x', schema, null);
      expect(fetchMock.mock.calls[0][1].headers['If-None-Match']).toBeUndefined();
    });
  });
});
