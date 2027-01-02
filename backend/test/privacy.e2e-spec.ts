import { strFromU8, unzipSync } from 'fflate';
import { Writable } from 'node:stream';
import { createECDH, randomBytes } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { PARAMS_PROVIDER_TOKEN } from 'nestjs-pino';
import pino from 'pino';
import {
  loggedError,
  REDACTED_PATHS,
  requestLog,
} from '../src/shared-kernel/infrastructure/logging/logger.module';
import { createE2eApp, device, type E2eApp } from './support/e2e-app';
import { appleToken, fakeProviders } from './support/fake-providers';
import { createMonth, monthUrl, seedHousehold } from './support/planning';
import {
  NOV,
  putTxn,
  recordTxn,
  seedNovemberLines,
  txnBody,
} from './support/tracking';
import { as } from './support/users';

/** Everything the server logs. The logger is made once per process, so every test here shares it. */
const logged: string[] = [];
const logStream = new Writable({
  write: (chunk, _enc, done) => (logged.push(String(chunk)), done()),
});
let e2e: E2eApp;
beforeAll(async () => {
  e2e = await createE2eApp([
    ...fakeProviders().overrides,
    {
      provide: PARAMS_PROVIDER_TOKEN,
      useValue: { pinoHttp: [requestLog('debug'), logStream] },
    },
  ]);
});
beforeEach(async () => {
  await e2e.reset();
  logged.length = 0;
});
afterAll(() => e2e.close());

const flush = () => new Promise((r) => setTimeout(r, 50));
const password = 'un mot de passe solide';
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

describe('Privacy (SC-002, Principle III)', () => {
  it('stores no password, access, refresh, link or re-auth token in plain text', async () => {
    const secrets: string[] = [password];
    const signUp = await e2e.client().post('/v1/auth/signup').send({
      email: 'u@example.com',
      password,
      firstName: 'U',
      locale: 'fr',
      device,
    });
    secrets.push(
      signUp.body.tokens.accessToken,
      signUp.body.tokens.refreshToken,
    );
    const refreshed = await e2e
      .client()
      .post('/v1/auth/refresh')
      .send({ refreshToken: signUp.body.tokens.refreshToken });
    secrets.push(
      refreshed.body.tokens.accessToken,
      refreshed.body.tokens.refreshToken,
    );
    const reauth = await e2e
      .client()
      .post('/v1/auth/reauthenticate')
      .set(auth(refreshed.body.tokens.accessToken))
      .send({ password });
    secrets.push(reauth.body.reauthToken);
    await e2e
      .client()
      .post('/v1/auth/password/forgot')
      .send({ email: 'u@example.com', locale: 'fr' });
    const apple = await e2e
      .client()
      .post('/v1/auth/apple')
      .send({
        identityToken: appleToken('a1', 'x@example.com'),
        authorizationCode: 'code-x',
        locale: 'fr',
        device,
      });
    secrets.push(apple.body.tokens.refreshToken, 'apple-refresh-for-code-x');
    const google = await e2e
      .client()
      .post('/v1/auth/google')
      .send({ idToken: 'valid:g1|u@example.com||U', locale: 'fr', device });
    secrets.push(google.body.linkToken);
    await flush();
    for (const mail of e2e.mailbox.mails)
      for (const link of mail.links) {
        const t = new URL(link).searchParams.get('t');
        if (t) secrets.push(t);
      }
    expect(secrets.filter(Boolean).length).toBeGreaterThan(8);

    const tables = await e2e.db.execute<{ tablename: string }>(
      sql`SELECT tablename FROM pg_tables WHERE schemaname = 'public'`,
    );
    for (const { tablename } of tables.rows) {
      const rows = await e2e.db.execute(
        sql.raw(`SELECT * FROM "${tablename}"`),
      );
      const dump = JSON.stringify(rows.rows, (_k, v: unknown) =>
        Buffer.isBuffer(v) ? v.toString('latin1') : v,
      );
      for (const secret of secrets.filter(Boolean))
        expect({ table: tablename, leaked: dump.includes(secret) }).toEqual({
          table: tablename,
          leaked: false,
        });
    }
  });

  it('never shows one user another user’s account data', async () => {
    const a = (
      await e2e.client().post('/v1/auth/signup').send({
        email: 'a@example.com',
        password,
        firstName: 'Alice',
        locale: 'fr',
        device,
      })
    ).body;
    const b = (
      await e2e.client().post('/v1/auth/signup').send({
        email: 'b@example.com',
        password,
        firstName: 'Bob',
        locale: 'fr',
        device,
      })
    ).body;
    const sessionsOfA = (
      await e2e.client().get('/v1/me/sessions').set(auth(a.tokens.accessToken))
    ).body.sessions;
    const meAsB = await e2e
      .client()
      .get('/v1/me')
      .set(auth(b.tokens.accessToken));
    expect(meAsB.body.email).toBe('b@example.com');
    expect(
      (
        await e2e
          .client()
          .delete(`/v1/me/sessions/${sessionsOfA[0].id}`)
          .set(auth(b.tokens.accessToken))
      ).status,
    ).toBe(404);
    const sessionsAsB = (
      await e2e.client().get('/v1/me/sessions').set(auth(b.tokens.accessToken))
    ).body.sessions;
    expect(sessionsAsB.map((s: { id: string }) => s.id)).not.toContain(
      sessionsOfA[0].id,
    );
  });

  it('redacts credentials and emails from logs', () => {
    const lines: string[] = [];
    const stream = new Writable({
      write: (chunk, _enc, done) => (lines.push(String(chunk)), done()),
    });
    const logger = pino(
      { redact: { paths: REDACTED_PATHS, censor: '[redacted]' } },
      stream,
    );
    logger.info({
      req: { headers: { authorization: 'Bearer secret-access' } },
      body: {
        password: 'hunter2hunter2',
        email: 'u@example.com',
        refreshToken: 'r1',
      },
    });
    const output = lines.join('');
    for (const secret of [
      'secret-access',
      'hunter2hunter2',
      'u@example.com',
      'r1"',
    ])
      expect(output).not.toContain(secret);
  });
});

describe('What the server writes in its log (spec 007)', () => {
  /** Nothing of `secrets` in the log, which did record `address`. */
  const expectSilent = async (
    address: string,
    secrets: Record<string, string>,
  ) => {
    await flush();
    const output = logged.join('');
    expect(output).toContain(address);
    const leaked = Object.keys(secrets).filter((name) => {
      expect(secrets[name].length).toBeGreaterThan(3);
      return output.includes(secrets[name]);
    });
    expect(leaked).toEqual([]);
  };
  const subscription = () => {
    const ecdh = createECDH('prime256v1');
    ecdh.generateKeys();
    return {
      endpoint: `https://fcm.googleapis.com/fcm/send/${randomBytes(12).toString('hex')}`,
      keys: {
        p256dh: ecdh.getPublicKey().toString('base64url'),
        auth: randomBytes(16).toString('base64url'),
      },
    };
  };

  it('has no cookie and no token of a browser session', async () => {
    const web = (path: string, body: object, cookie = '') =>
      e2e
        .client()
        .post(path)
        .set('X-Two-Cents-Client', 'web')
        .set('Origin', 'https://web.test')
        .set('Cookie', cookie)
        .send(body);
    const cookieOf = (res: { headers: Record<string, unknown> }) =>
      (res.headers['set-cookie'] as string[])[0].split(';')[0];
    const signUp = await web('/v1/auth/signup', {
      email: 'maelle@example.com',
      password,
      firstName: 'Maëlle',
      locale: 'fr',
      device: { deviceName: 'Safari', platform: 'web' },
    });
    const first = cookieOf(signUp);
    const refreshed = await web('/v1/auth/web/refresh', {}, first);
    expect(refreshed.status).toBe(200);
    await expectSilent('/v1/auth/web/refresh', {
      firstCookie: first.split('=')[1],
      secondCookie: cookieOf(refreshed).split('=')[1],
      firstAccess: signUp.body.tokens.accessToken,
      secondAccess: refreshed.body.tokens.accessToken,
      email: 'maelle@example.com',
      password,
    });
  });

  it('has no address or key of a browser that gets notifications, even when saving fails', async () => {
    const h = await seedHousehold(e2e);
    const s = subscription();
    const body = { ...s, timeZone: 'Europe/Paris' };
    const put = () => as(e2e, h.maelle).put('/v1/me/push-devices/web', body);
    expect((await put()).status).toBeLessThan(300);
    await e2e.db.execute(
      sql`ALTER TABLE push_device RENAME TO push_device_away`,
    );
    try {
      expect((await put()).status).toBe(500);
    } finally {
      await e2e.db.execute(
        sql`ALTER TABLE push_device_away RENAME TO push_device`,
      );
    }
    await expectSilent('/v1/me/push-devices/web', {
      endpoint: s.endpoint,
      p256dh: s.keys.p256dh,
      auth: s.keys.auth,
    });
  });

  it('has no amount and no label, even when saving fails', async () => {
    const h = await seedHousehold(e2e);
    await createMonth(e2e, h, NOV);
    const body = txnBody({ label: 'Bijou secret', amountMinor: '98765432' });
    await e2e.db.execute(
      sql`ALTER TABLE txn ADD CONSTRAINT forced CHECK (label <> 'Bijou secret') NOT VALID`,
    );
    try {
      const { res } = await putTxn(e2e, h, h.maelle, body);
      expect(res.status).toBe(500);
      expect(JSON.stringify(res.body)).not.toContain('Bijou');
    } finally {
      await e2e.db.execute(sql`ALTER TABLE txn DROP CONSTRAINT forced`);
    }
    await expectSilent('/transactions/', {
      label: 'Bijou secret',
      amount: '98765432',
    });
    // Still enough to find the fault.
    expect(logged.join('')).toMatch(/forced|23514/);
  });

  it('has no address quoted by a mail server', () => {
    const refused = new Error('550 <maelle@example.com>: no such user');
    expect(loggedError(refused)).toMatchObject({
      type: 'Error',
      message: '550 <[redacted]>: no such user',
    });
    expect(JSON.stringify(loggedError(refused))).not.toContain('maelle');
  });
});

describe("Someone else's private line (spec 008 SC-003)", () => {
  it('is nowhere in what another editor can read, be refused, export or find in the log', async () => {
    const h = await seedHousehold(e2e);
    const L = await seedNovemberLines(e2e, h);
    const mine = as(e2e, h.maelle);
    const root = `/v1/budgets/${h.budgetId}`;
    const line = (
      (await mine.get(monthUrl(h, NOV))).body.lines as {
        id: string;
        seriesId: string;
        version: number;
      }[]
    ).find((l) => l.id === L.psy)!;
    const renamed = await mine.patch(monthUrl(h, NOV, `/lines/${L.psy}`), {
      expectedVersion: line.version,
      label: 'Hypnotiseur',
      scope: 'this_month_only',
    });
    expect(renamed.status).toBe(200);
    const payer = { kind: 'member', membershipId: h.m };
    const txn = await recordTxn(
      e2e,
      h,
      h.maelle,
      txnBody({
        label: 'Consultation',
        amountMinor: '7317',
        payer,
        parts: [{ lineId: L.psy, amountMinor: '7317' }],
      }),
    );
    const rule = await mine.post(`${root}/recurring-transactions`, {
      label: 'Abonnement discret',
      amountMinor: '8429',
      dayOfMonth: 20,
      payer,
      paymentMethod: 'personal_card',
      seriesId: line.seriesId,
      startsOn: NOV,
    });
    expect(rule.status).toBe(201);
    const secrets = ['Hypnotiseur', 'Consultation', 'Abonnement', '8429'];

    const theirs = as(e2e, h.fabien);
    const leaks = (text: string) => secrets.filter((s) => text.includes(s));
    const addresses = [
      monthUrl(h, NOV),
      monthUrl(h, NOV, '/tracking'),
      monthUrl(h, NOV, '/transactions'),
      monthUrl(h, NOV, '/dashboard'),
      monthUrl(h, NOV, '/history?all=true'),
      `${root}/recurring-transactions`,
      `${root}/transaction-hints`,
    ];
    // Maëlle reads each of them, or the check below would prove nothing.
    const own = await Promise.all(addresses.map((a) => mine.get(a)));
    expect(leaks(JSON.stringify(own.map((r) => r.body)))).toEqual(secrets);
    for (const address of addresses) {
      const res = await theirs.get(address);
      expect({ address, status: res.status }).toEqual({ address, status: 200 });
      expect({ address, leaks: leaks(JSON.stringify(res.body)) }).toEqual({
        address,
        leaks: [],
      });
    }

    // Refusals do not show the current state either, whatever the version.
    const txnId = txn.id;
    for (const expectedVersion of [1, 99]) {
      const query = `?expectedVersion=${expectedVersion}`;
      const refusals = [
        await theirs.patch(monthUrl(h, NOV, `/lines/${L.psy}`), {
          expectedVersion,
          label: 'x',
        }),
        await theirs.delete(monthUrl(h, NOV, `/lines/${L.psy}`) + query),
        await theirs.patch(`${root}/transactions/${txnId}`, {
          expectedVersion,
          label: 'x',
        }),
        await theirs.delete(`${root}/transactions/${txnId}${query}`),
        await theirs.delete(
          `${root}/recurring-transactions/${rule.body.id}${query}`,
        ),
      ];
      for (const res of refusals) {
        expect(res.status).toBeGreaterThanOrEqual(400);
        expect(res.status).toBeLessThan(500);
        expect(leaks(JSON.stringify(res.body))).toEqual([]);
      }
    }

    const exported = await theirs
      .get('/v1/me/export')
      .buffer(true)
      .parse((r, cb) => {
        const chunks: Buffer[] = [];
        r.on('data', (c: Buffer) => chunks.push(c));
        r.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    const files = Object.values(
      unzipSync(new Uint8Array(exported.body as Buffer)),
    ).map((f) => strFromU8(f));
    expect(files.length).toBeGreaterThan(0);
    expect(leaks(files.join('\n'))).toEqual([]);
    await flush();
    expect(leaks(logged.join('').replace(/"[\w-]{36}"/g, ''))).toEqual([]);
  });
});
