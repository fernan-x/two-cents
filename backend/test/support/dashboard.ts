import { device, type E2eApp } from './e2e-app';
import { monthUrl, type Household } from './planning';
import { NOV } from './tracking';
import { as, type TestUser } from './users';

/** The dashboard of a month as `user` sees it. */
export async function dashboard(
  e2e: E2eApp,
  h: Household,
  user: TestUser,
  start = NOV,
) {
  const res = await as(e2e, user).get(monthUrl(h, start, '/dashboard'));
  if (res.status !== 200)
    throw new Error(
      `dashboard failed: ${res.status} ${JSON.stringify(res.body)}`,
    );
  return res.body;
}

export const changeStatus = async (
  e2e: E2eApp,
  h: Household,
  start: string,
  ...actions: ('activate' | 'close' | 'reopen')[]
) => {
  for (const action of actions) {
    const res = await as(e2e, h.fabien).post(monthUrl(h, start, '/status'), {
      action,
    });
    if (res.status !== 200 && res.status !== 201)
      throw new Error(`${action}: ${res.status} ${JSON.stringify(res.body)}`);
  }
};

/** Moves the clock, then signs `users` in again: access tokens last minutes. */
export async function travel(
  e2e: E2eApp,
  now: string,
  ...users: TestUser[]
): Promise<void> {
  e2e.clock.set(now);
  for (const user of users) {
    const res = await e2e.client().post('/v1/auth/login').send({
      email: user.email,
      password: 'un mot de passe solide',
      device,
    });
    if (res.status !== 200) throw new Error(`login failed: ${res.status}`);
    user.token = res.body.tokens.accessToken as string;
  }
}
