import { buildServices } from '../testing/build';
import { LogOutWithRefreshToken, RefreshSession } from './sessions';
import { SignUp } from './sign-up';

/** data-model.md (spec 007) "Refresh, for a `web` session": reloads may lose an answer and its cookie. */
async function setup(platform: 'web' | 'ios' | 'android') {
  const s = buildServices();
  const { f } = s;
  const signUp = new SignUp(
    f.users,
    f.hasher,
    f.breach,
    f.events,
    f.tx,
    f.ids,
    f.clock,
    s.sessionIssuer,
    s.confirmation,
  );
  const refresh = new RefreshSession(
    f.sessions,
    f.secrets,
    f.accessTokens,
    f.events,
    f.tx,
    f.clock,
  );
  const logOut = new LogOutWithRefreshToken(f.sessions, f.secrets, f.clock);
  const { tokens } = await signUp.execute({
    email: 'u@example.com',
    password: 'un mot de passe solide',
    firstName: 'U',
    locale: 'fr',
    device: { deviceName: 'Safari', platform },
  });
  return { f, refresh, logOut, first: tokens.refreshToken };
}
const next = async (r: Promise<{ tokens: { refreshToken: string } }>) =>
  (await r).tokens.refreshToken;

describe('RefreshSession for browsers', () => {
  it('rotates the current token', async () => {
    const { refresh, first } = await setup('web');
    const second = await next(refresh.execute(first));
    expect(second).not.toBe(first);
    await expect(refresh.execute(second)).resolves.toBeDefined();
  });

  it('accepts the previous token up to 60 seconds after a rotation', async () => {
    const { f, refresh, first } = await setup('web');
    await refresh.execute(first);
    f.clock.advance(60_000);
    const third = await next(refresh.execute(first));
    await expect(refresh.execute(third)).resolves.toBeDefined();
  });

  it('ends the session when the previous token comes later', async () => {
    const { f, refresh, first } = await setup('web');
    const second = await next(refresh.execute(first));
    f.clock.advance(60_001);
    await expect(refresh.execute(first)).rejects.toMatchObject({
      code: 'SESSION_ENDED',
      details: { reason: 'reuse_detected' },
    });
    await expect(refresh.execute(second)).rejects.toMatchObject({
      code: 'SESSION_ENDED',
    });
  });

  it('does not let repeated reuse extend the 60 seconds', async () => {
    const { f, refresh, first } = await setup('web');
    await refresh.execute(first);
    f.clock.advance(40_000);
    await refresh.execute(first);
    f.clock.advance(40_000);
    await expect(refresh.execute(first)).rejects.toMatchObject({
      details: { reason: 'reuse_detected' },
    });
  });

  it('never accepts the previous token of an ended session', async () => {
    const { refresh, logOut, first } = await setup('web');
    const second = await next(refresh.execute(first));
    await logOut.execute(second);
    await expect(refresh.execute(first)).rejects.toMatchObject({
      code: 'SESSION_ENDED',
      details: { reason: 'logout' },
    });
  });

  it('ends nothing for an unknown token', async () => {
    const { refresh } = await setup('web');
    await expect(refresh.execute('unknown')).rejects.toMatchObject({
      details: { reason: 'expired' },
    });
  });

  it.each(['ios', 'android'] as const)(
    'keeps refusing any reuse on %s',
    async (platform) => {
      const { refresh, first } = await setup(platform);
      await refresh.execute(first);
      await expect(refresh.execute(first)).rejects.toMatchObject({
        details: { reason: 'reuse_detected' },
      });
    },
  );
});

describe('LogOutWithRefreshToken', () => {
  it('ends the session with its current or previous token, and accepts anything', async () => {
    const { refresh, logOut, first } = await setup('web');
    const second = await next(refresh.execute(first));
    await logOut.execute(first);
    await expect(refresh.execute(second)).rejects.toMatchObject({
      details: { reason: 'logout' },
    });
    await expect(logOut.execute('unknown')).resolves.toBeUndefined();
    await expect(logOut.execute(second)).resolves.toBeUndefined();
  });
});
