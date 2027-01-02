import { createECDH, randomBytes } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { strFromU8, unzipSync } from 'fflate';
import { RecurringJob } from '../../src/tracking/infrastructure/jobs/recurring.job';
import { changeStatus } from '../support/dashboard';
import { createE2eApp, type E2eApp } from '../support/e2e-app';
import {
  monthUrl,
  seedHousehold,
  seedNovembre2026,
  type Household,
} from '../support/planning';
import { NOV } from '../support/tracking';
import { as, signUpUser, type TestUser } from '../support/users';

/** A subscription as a browser makes it: a real public key and a 16-byte secret. */
const subscription = (
  endpoint = `https://fcm.googleapis.com/fcm/send/${randomBytes(6).toString('hex')}`,
) => {
  const ecdh = createECDH('prime256v1');
  ecdh.generateKeys();
  return {
    endpoint,
    keys: {
      p256dh: ecdh.getPublicKey().toString('base64url'),
      auth: randomBytes(16).toString('base64url'),
    },
  };
};
const target = (s: ReturnType<typeof subscription>) => ({
  endpoint: s.endpoint,
  ...s.keys,
});

/** Spec 007 US6, FR-050: notifications in the browser. */
describe('web push', () => {
  let e2e: E2eApp;
  beforeAll(async () => {
    e2e = await createE2eApp();
  });
  afterAll(() => e2e.close());
  beforeEach(() => e2e.reset());

  const put = (user: TestUser, body: object) =>
    as(e2e, user).put('/v1/me/push-devices/web', body);
  const devices = async () =>
    (
      await e2e.db.execute<Record<string, string | null>>(
        sql`SELECT user_id, web_endpoint, expo_push_token, platform, time_zone FROM push_device`,
      )
    ).rows;

  it('gives the public key to signed-in members', async () => {
    const user = await signUpUser(e2e);
    const res = await as(e2e, user).get('/v1/push/web-key');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ publicKey: process.env.VAPID_PUBLIC_KEY });
  });

  it('answers 404 when push is not configured', async () => {
    const saved = { ...process.env };
    for (const k of ['PUBLIC_KEY', 'PRIVATE_KEY', 'SUBJECT'])
      process.env[`VAPID_${k}`] = '';
    const off = await createE2eApp();
    try {
      const user = await signUpUser(off);
      expect((await as(off, user).get('/v1/push/web-key')).status).toBe(404);
    } finally {
      Object.assign(process.env, saved);
      await off.close();
    }
  });

  it('registers, replaces and removes the browser of a session', async () => {
    const user = await signUpUser(e2e);
    const first = subscription();
    expect(
      (await put(user, { ...first, timeZone: 'Europe/Paris' })).status,
    ).toBe(204);
    expect(await devices()).toEqual([
      {
        user_id: user.userId,
        web_endpoint: first.endpoint,
        expo_push_token: null,
        platform: 'web',
        time_zone: 'Europe/Paris',
      },
    ]);
    const second = subscription();
    await put(user, second);
    expect((await devices()).map((d) => d.web_endpoint)).toEqual([
      second.endpoint,
    ]);
    await as(e2e, user).delete('/v1/me/push-devices/current');
    expect(await devices()).toEqual([]);
  });

  it('moves a browser to the last member who signed in on it', async () => {
    const [a, b] = [await signUpUser(e2e), await signUpUser(e2e)];
    const shared = subscription();
    await put(a, shared);
    await put(b, shared);
    expect((await devices()).map((d) => d.user_id)).toEqual([b.userId]);
  });

  it('turns a phone session into a browser one and back', async () => {
    const user = await signUpUser(e2e);
    const phone = { expoPushToken: 'ExponentPushToken[x]', platform: 'ios' };
    await as(e2e, user).put('/v1/me/push-devices', phone);
    expect((await put(user, subscription())).status).toBe(204);
    expect((await as(e2e, user).put('/v1/me/push-devices', phone)).status).toBe(
      204,
    );
    expect(await devices()).toMatchObject([
      { web_endpoint: null, expo_push_token: phone.expoPushToken },
    ]);
  });

  it('dies with its session', async () => {
    const user = await signUpUser(e2e);
    await put(user, subscription());
    await e2e.db.execute(
      sql`DELETE FROM sessions WHERE id = ${user.sessionId}`,
    );
    expect(await devices()).toEqual([]);
  });

  it('accepts the known push services only', async () => {
    const user = await signUpUser(e2e);
    for (const url of [
      'https://fcm.googleapis.com/fcm/send/a',
      'https://updates.push.services.mozilla.com/wpush/v2/a',
      'https://web.push.apple.com/a',
      'https://wns2-par02p.notify.windows.com/w/?token=a',
    ])
      expect([url, (await put(user, subscription(url))).status]).toEqual([
        url,
        204,
      ]);
    for (const url of [
      'http://fcm.googleapis.com/fcm/send/a',
      'https://localhost/a',
      'https://127.0.0.1/a',
      'https://10.0.0.8/a',
      'https://[::1]/a',
      'https://example.com/a',
      'https://fcm.googleapis.com.example.com/a',
      'https://evilnotify.windows.com/a',
      'https://fcm.googleapis.com:8443/a',
      'https://fcm.googleapis.com@example.com/a',
      'https://me:secret@fcm.googleapis.com/a',
    ]) {
      const res = await put(user, subscription(url));
      expect([url, res.status]).toEqual([url, 400]);
      expect(JSON.stringify(res.body)).not.toContain('example.com');
    }
  });

  it('refuses keys that no message could be encrypted with', async () => {
    const user = await signUpUser(e2e);
    const s = subscription();
    for (const keys of [
      { ...s.keys, p256dh: 'short' },
      { ...s.keys, auth: 'short' },
    ])
      expect((await put(user, { ...s, keys })).status).toBe(400);
    expect(await devices()).toEqual([]);
  });

  it('is in the export, without its address or keys', async () => {
    const user = await signUpUser(e2e);
    const s = subscription();
    await put(user, { ...s, timeZone: 'Europe/Paris' });
    const res = await as(e2e, user)
      .get('/v1/me/export')
      .buffer(true)
      .parse((r, cb) => {
        const chunks: Buffer[] = [];
        r.on('data', (c: Buffer) => chunks.push(c));
        r.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    const zip = unzipSync(new Uint8Array(res.body as Buffer));
    expect(strFromU8(zip['notification_devices.csv'])).toMatch(
      /web.*fcm\.googleapis\.com.*Europe\/Paris/,
    );
    const all = Object.values(zip)
      .map((f) => strFromU8(f))
      .join('\n');
    for (const secret of [s.endpoint, s.keys.p256dh, s.keys.auth])
      expect(all).not.toContain(secret);
  });

  describe('messages', () => {
    let h: Household;
    beforeEach(async () => {
      h = await seedHousehold(e2e);
      await seedNovembre2026(e2e, h);
    });

    it('reach browsers and phones, and never say an amount', async () => {
      const s = subscription();
      await put(h.maelle, s);
      await as(e2e, h.fabien).put('/v1/me/push-devices', {
        expoPushToken: 'ExponentPushToken[fabien]',
        platform: 'ios',
      });
      for (const user of [h.maelle, h.fabien])
        await as(e2e, user).put(`/v1/budgets/${h.budgetId}/recap-preference`, {
          enabled: true,
        });
      await changeStatus(e2e, h, NOV, 'activate', 'close');
      await e2e.drainOutbox();
      expect(e2e.pushes.sent).toHaveLength(1);
      const [message] = e2e.pushes.sent;
      expect(message.to).toHaveLength(2);
      expect(message.to).toEqual(
        expect.arrayContaining(['ExponentPushToken[fabien]', target(s)]),
      );
      expect(message.title).toBe('Novembre 2026 est clôturé');
      expect(message.body).not.toMatch(/\d|€/);
    });

    it('opens the budget from the "could not be created" message', async () => {
      await put(h.fabien, subscription());
      const rent = (
        await as(e2e, h.fabien).get(monthUrl(h, NOV))
      ).body.lines.find((l: { label: string }) => l.label === 'Loyer');
      await as(e2e, h.fabien).post(
        `/v1/budgets/${h.budgetId}/recurring-transactions`,
        {
          label: 'Loyer secret',
          amountMinor: '95123',
          dayOfMonth: 5,
          payer: { kind: 'joint' },
          paymentMethod: 'transfer',
          seriesId: rent.seriesId,
          startsOn: '2026-11-01',
        },
      );
      await changeStatus(e2e, h, NOV, 'activate', 'close');
      await e2e.app.get(RecurringJob).run();
      const skipped = e2e.pushes.sent.filter(
        (m) => m.data?.kind === 'recurring_skipped',
      );
      expect(skipped.length).toBeGreaterThan(0);
      expect(skipped[0].data?.url).toBe(`/budgets/${h.budgetId}`);
      expect(skipped[0].title + skipped[0].body).not.toMatch(/secret|951/);
    });
  });
});
