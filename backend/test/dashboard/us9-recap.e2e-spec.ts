import { sql } from 'drizzle-orm';
import { changeStatus } from '../support/dashboard';
import { createE2eApp, type E2eApp } from '../support/e2e-app';
import {
  monthUrl,
  seedHousehold,
  seedNovembre2026,
  type Household,
} from '../support/planning';
import { NOV } from '../support/tracking';
import { as, type TestUser } from '../support/users';

/** US9: one opt-in push per closed month, with no amounts (FR-029, FR-030). */
describe('month recap', () => {
  let e2e: E2eApp;
  let h: Household;
  const pref = () => `/v1/budgets/${h.budgetId}/recap-preference`;
  const turnOn = (user: TestUser) =>
    as(e2e, user).put(pref(), { enabled: true });
  const token = (user: TestUser) =>
    `ExponentPushToken[${user.firstName.normalize('NFD').replace(/\W/g, '')}]`;

  beforeAll(async () => {
    e2e = await createE2eApp();
  });
  afterAll(() => e2e.close());
  beforeEach(async () => {
    await e2e.reset();
    h = await seedHousehold(e2e);
    await seedNovembre2026(e2e, h);
    for (const user of [h.fabien, h.maelle, h.victor])
      await e2e.db.execute(sql`
        INSERT INTO push_device (id, user_id, session_id, expo_push_token, platform, updated_at)
        VALUES (gen_random_uuid(), ${user.userId}, ${user.sessionId}, ${token(user)}, 'ios', now())`);
  });

  it('is off by default and belongs to its member, Viewers included', async () => {
    expect((await as(e2e, h.maelle).get(pref())).body).toEqual({
      enabled: false,
    });
    expect((await turnOn(h.victor)).body).toEqual({ enabled: true });
    expect((await as(e2e, h.victor).get(pref())).body.enabled).toBe(true);
    expect((await as(e2e, h.maelle).get(pref())).body.enabled).toBe(false);
  });

  it('reaches only those who asked, once, and says nothing private', async () => {
    await turnOn(h.maelle);
    await changeStatus(e2e, h, NOV, 'activate', 'close', 'reopen', 'close');
    const messages = JSON.stringify(
      (
        await e2e.db.execute(
          sql`SELECT payload FROM nest_outbox.messages WHERE topic = 'month.closed'`,
        )
      ).rows,
    );
    await e2e.drainOutbox();
    expect(e2e.pushes.sent).toEqual([
      {
        to: [token(h.maelle)],
        title: 'Novembre 2026 est clôturé',
        body: 'Voir le récap',
        data: { url: `/budgets/${h.budgetId}?month=${NOV}` },
      },
    ]);
    for (const s of ['483868', '4838', 'Loyer', 'Psy'])
      expect(messages).not.toContain(s);
  });

  it('sends nothing when nobody asked, to a former member, or when closing fails', async () => {
    await turnOn(h.maelle);
    // A Draft month cannot be closed.
    const failed = await as(e2e, h.fabien).post(monthUrl(h, NOV, '/status'), {
      action: 'close',
    });
    expect(failed.status).toBe(409);
    await e2e.drainOutbox();
    expect(e2e.pushes.sent).toEqual([]);

    await e2e.db.execute(
      sql`UPDATE membership SET left_at = now(), left_reason = 'left' WHERE id = ${h.m}`,
    );
    await changeStatus(e2e, h, NOV, 'activate', 'close');
    await e2e.drainOutbox();
    expect(e2e.pushes.sent).toEqual([]);
  });

  it('sends nothing for a month closed before the feature or by an import', async () => {
    await turnOn(h.maelle);
    // What the migration and the import both leave behind.
    await e2e.db.execute(sql`UPDATE budget_month SET recap_queued_at = now()`);
    await changeStatus(e2e, h, NOV, 'activate', 'close');
    await e2e.drainOutbox();
    expect(e2e.pushes.sent).toEqual([]);
  });
});
