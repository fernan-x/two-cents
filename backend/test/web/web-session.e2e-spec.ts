import { WebAuthResult } from '@two-cents/shared/contracts';
import type { Response } from 'supertest';
import { refreshCookie } from '../../src/identity/presentation/http/refresh-cookie';
import { createE2eApp, device, type E2eApp } from '../support/e2e-app';
import { fakeProviders, googleToken } from '../support/fake-providers';

let e2e: E2eApp;
beforeAll(async () => {
  e2e = await createE2eApp(fakeProviders().overrides);
});
beforeEach(() => e2e.reset());
afterAll(() => e2e.close());

const ORIGIN = 'https://web.test';
const browser = { deviceName: 'Safari sur iPhone', platform: 'web' as const };
const account = {
  email: 'user@example.com',
  password: 'un mot de passe solide',
  firstName: 'Fabien',
  locale: 'fr',
};
const web = (path: string, body: object = {}, cookie?: string) => {
  const req = e2e
    .client()
    .post(path)
    .set('X-Two-Cents-Client', 'web')
    .set('Origin', ORIGIN);
  return (cookie ? req.set('Cookie', cookie) : req).send(body);
};
const cookiesOf = (res: Response): string[] =>
  (res.headers['set-cookie'] as unknown as string[] | undefined) ?? [];
const cookie = (res: Response) => cookiesOf(res)[0]?.split(';')[0];
const signUp = () => web('/v1/auth/signup', { ...account, device: browser });

describe('Browser sessions (spec 007)', () => {
  it('puts the refresh token in an HttpOnly cookie and never in the body', async () => {
    const res = await signUp();
    expect(res.status).toBe(201);
    expect(() => WebAuthResult.parse(res.body)).not.toThrow();
    expect(JSON.stringify(res.body)).not.toContain('refreshToken');
    expect(cookiesOf(res)).toHaveLength(1);
    expect(cookiesOf(res)[0]).toMatch(
      /^tc_refresh=[^;]+; Max-Age=7776000; Path=\/v1\/auth;.*HttpOnly; SameSite=Strict/,
    );
    expect(cookiesOf(res)[0]).not.toContain(res.body.tokens.accessToken);
  });

  it('is Secure, with a protected name, in production', () => {
    expect(refreshCookie(true).name).toBe('__Secure-tc_refresh');
    expect(refreshCookie(true).options).toMatchObject({
      secure: true,
      httpOnly: true,
      sameSite: 'strict',
      path: '/v1/auth',
    });
  });

  it('covers every sign-in route', async () => {
    await signUp();
    const login = await web('/v1/auth/login', {
      email: account.email,
      password: account.password,
      device: browser,
    });
    const google = await web('/v1/auth/google', {
      idToken: googleToken('g-1', 'maelle@example.com'),
      locale: 'fr',
      device: browser,
    });
    const required = await web('/v1/auth/google', {
      idToken: googleToken('g-2', account.email),
      locale: 'fr',
      device: browser,
    });
    expect(required.body.error).toBe('LINK_REQUIRED');
    expect(cookiesOf(required)).toHaveLength(0);
    const linked = await web('/v1/auth/link/password', {
      linkToken: required.body.linkToken,
      password: account.password,
      device: browser,
    });
    for (const res of [login, google, linked]) {
      expect(res.status).toBeLessThan(300);
      expect(JSON.stringify(res.body)).not.toContain('refreshToken');
      expect(cookie(res)).toMatch(/^tc_refresh=/);
    }
  });

  it('refreshes from the cookie, also just after losing an answer', async () => {
    const created = await signUp();
    const first = cookie(created);
    const res = await web('/v1/auth/web/refresh', {}, first);
    expect(res.status).toBe(200);
    expect(Object.keys(res.body.tokens).sort()).toEqual([
      'accessToken',
      'accessTokenExpiresAt',
    ]);
    expect(cookie(res)).not.toBe(first);
    expect((await web('/v1/auth/web/refresh', {}, first)).status).toBe(200);
    const me = await e2e
      .client()
      .get('/v1/me')
      .set('Authorization', `Bearer ${res.body.tokens.accessToken}`);
    expect(me.status).toBe(200);
  });

  it('answers 401 without a cookie, and clears the cookie of an ended session', async () => {
    const none = await web('/v1/auth/web/refresh');
    expect(none.status).toBe(401);
    expect(none.body).toEqual({ error: 'UNAUTHENTICATED' });
    const ended = await web('/v1/auth/web/refresh', {}, 'tc_refresh=unknown');
    expect(ended.status).toBe(401);
    expect(ended.body).toEqual({ error: 'SESSION_ENDED', reason: 'expired' });
    expect(cookiesOf(ended)[0]).toMatch(
      /^tc_refresh=;.*Expires=Thu, 01 Jan 1970/,
    );
  });

  it('logs out with the cookie only, even when the session is already over', async () => {
    const created = await signUp();
    const out = await web('/v1/auth/web/logout', {}, cookie(created));
    expect(out.status).toBe(204);
    expect(cookiesOf(out)[0]).toMatch(/^tc_refresh=;/);
    const me = await e2e
      .client()
      .get('/v1/me')
      .set('Authorization', `Bearer ${created.body.tokens.accessToken}`);
    expect(me.body).toEqual({ error: 'SESSION_ENDED', reason: 'logout' });
    expect((await web('/v1/auth/web/logout', {}, cookie(created))).status).toBe(
      204,
    );
    expect((await web('/v1/auth/web/logout')).status).toBe(204);
  });

  it('refuses other origins, a missing origin and a missing header', async () => {
    const created = await signUp();
    const post = (path: string, headers: Record<string, string>) =>
      e2e
        .client()
        .post(path)
        .set({ Cookie: cookie(created), ...headers })
        .send({
          email: account.email,
          password: account.password,
          device: browser,
        });
    const client = { 'X-Two-Cents-Client': 'web' };
    for (const res of [
      await post('/v1/auth/web/refresh', {
        ...client,
        Origin: 'https://evil.test',
      }),
      await post('/v1/auth/web/refresh', client),
      await post('/v1/auth/web/refresh', { Origin: ORIGIN }),
      await post('/v1/auth/web/logout', {
        ...client,
        Origin: 'https://evil.test',
      }),
      await post('/v1/auth/login', { ...client, Origin: 'https://evil.test' }),
      await post('/v1/auth/login', client),
    ]) {
      expect(res.status).toBe(403);
      expect(res.body).toEqual({ error: 'ORIGIN_NOT_ALLOWED' });
      expect(cookiesOf(res)).toHaveLength(0);
    }
  });

  it('answers phones exactly as before', async () => {
    const res = await e2e
      .client()
      .post('/v1/auth/signup')
      .send({ ...account, device });
    expect(res.status).toBe(201);
    expect(res.body.tokens.refreshToken).toEqual(expect.any(String));
    expect(cookiesOf(res)).toHaveLength(0);
    const refreshed = await e2e
      .client()
      .post('/v1/auth/refresh')
      .send({ refreshToken: res.body.tokens.refreshToken });
    expect(refreshed.body.tokens.refreshToken).toEqual(expect.any(String));
    expect(cookiesOf(refreshed)).toHaveLength(0);
  });
});
