import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { sql } from 'drizzle-orm';
import { createE2eApp, device, type E2eApp } from '../support/e2e-app';
import { fakeProviders } from '../support/fake-providers';

const BODY = readFileSync(
  join(__dirname, '../../drizzle/0011_web.sql'),
  'utf8',
);

describe('web migration (spec 007)', () => {
  let e2e: E2eApp;
  let ids: { user: string; session: string };
  beforeAll(async () => {
    e2e = await createE2eApp(fakeProviders().overrides);
  });
  beforeEach(async () => {
    await e2e.reset();
    await e2e.client().post('/v1/auth/signup').send({
      email: 'user@example.com',
      password: 'un mot de passe solide',
      firstName: 'Fabien',
      locale: 'fr',
      device,
    });
    const { rows } = await e2e.db.execute<{ user: string; session: string }>(
      sql`SELECT user_id AS "user", id AS session FROM sessions`,
    );
    ids = rows[0];
  });
  afterAll(() => e2e.close());

  const insert = (
    platform: string,
    expo: string | null,
    endpoint: string | null,
    key: string | null,
    auth = key,
  ) =>
    e2e.db.execute(sql`
      INSERT INTO push_device (id, user_id, session_id, expo_push_token, web_endpoint, web_p256dh, web_auth, platform, updated_at)
      VALUES (gen_random_uuid(), ${ids.user}, ${ids.session}, ${expo}, ${endpoint}, ${key}, ${auth}, ${platform}::push_platform, now())`);

  it('keeps accepting phones, and accepts browsers', async () => {
    await insert('ios', 'ExponentPushToken[a]', null, null);
    await e2e.db.execute(sql`DELETE FROM push_device`);
    await insert('web', null, 'https://fcm.googleapis.com/x', 'k');
  });

  it('wants exactly one target, and both keys with an address', async () => {
    await expect(insert('ios', null, null, null)).rejects.toThrow();
    await expect(
      insert('web', 'ExponentPushToken[a]', 'https://x', 'k'),
    ).rejects.toThrow();
    await expect(insert('web', null, 'https://x', null)).rejects.toThrow();
    await expect(insert('web', null, 'https://x', 'k', null)).rejects.toThrow();
    await expect(
      insert('ios', 'ExponentPushToken[a]', null, 'k'),
    ).rejects.toThrow();
  });

  it('only adds: no column, table or row is removed', () => {
    expect(BODY).not.toMatch(/DROP (COLUMN|TABLE|TYPE)|DELETE|UPDATE/);
    expect(BODY.match(/'web'/g)).toHaveLength(1);
  });
});
