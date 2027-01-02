import { sql } from 'drizzle-orm';
import { NudgeJob } from '../../src/habits/infrastructure/jobs/nudge.job';
import { changeStatus, travel } from '../support/dashboard';
import { createE2eApp, type E2eApp } from '../support/e2e-app';
import { habits, habitsUrl } from '../support/habits';
import { seedHousehold, type Household } from '../support/planning';
import { NOV, seedNovemberLines } from '../support/tracking';
import { as, type TestUser } from '../support/users';

const PREFS = {
  mascot: true,
  streak: true,
  badges: true,
  nudges: true,
  nudgeHour: 19,
};

/** US4: personal settings, and at most one gentle push a day (FR-025 to FR-028). */
describe('preferences and nudges', () => {
  let e2e: E2eApp;
  let h: Household;
  const set = (user: TestUser, over: object = {}) =>
    as(e2e, user).put(habitsUrl(h, 'habit-preferences'), { ...PREFS, ...over });
  /** Runs the hourly job at `iso` and answers the texts sent. */
  const at = async (iso: string) => {
    e2e.clock.set(iso);
    e2e.pushes.clear();
    await e2e.app.get(NudgeJob).run();
    return e2e.pushes.sent.map((p) => p.body);
  };
  const evening = (day: number) =>
    at(`2026-11-${String(day).padStart(2, '0')}T18:10:00Z`); // 19:10 in Paris
  const CHECK_IN = '🐾 Une dépense à noter, ou rien aujourd’hui ?';
  const REVIEW = '🐾 Le bilan du mois vous attend';

  beforeAll(async () => {
    e2e = await createE2eApp();
  });
  afterAll(() => e2e.close());
  beforeEach(async () => {
    await e2e.reset();
    h = await seedHousehold(e2e);
    await seedNovemberLines(e2e, h);
    for (const user of [h.fabien, h.maelle, h.victor])
      await as(e2e, user).put('/v1/me/push-devices', {
        expoPushToken: `ExponentPushToken[${user.userId}]`,
        platform: 'ios',
        timeZone: 'Europe/Paris',
      });
  });

  it('keeps preferences personal, with nudges off by default', async () => {
    expect((await habits(e2e, h, h.maelle)).preferences).toEqual({
      ...PREFS,
      nudges: false,
    });
    const off = { streak: false, badges: false, nudges: false };
    expect((await set(h.victor, off)).status).toBe(200);
    expect((await habits(e2e, h, h.victor)).preferences.streak).toBe(false);
    expect((await habits(e2e, h, h.maelle)).preferences.streak).toBe(true);
    for (const nudgeHour of [8, 21])
      expect((await set(h.maelle, { nudgeHour })).status).toBe(400);
    expect(await evening(17)).toEqual([]);
  });

  it('sends one push at the chosen hour, however often the job runs', async () => {
    await set(h.maelle);
    expect(await at('2026-11-17T17:10:00Z')).toEqual([]);
    expect(await evening(17)).toEqual([CHECK_IN]);
    expect(e2e.pushes.sent[0].to).toEqual([
      `ExponentPushToken[${h.maelle.userId}]`,
    ]);
    expect(await evening(17)).toEqual([]);
    await set(h.maelle, { nudgeHour: 20 });
    expect(await at('2026-11-17T19:10:00Z')).toEqual([]);
  });

  it('speaks in the dog’s name, unless the member turned it off (FR-028)', async () => {
    await as(e2e, h.fabien).put(habitsUrl(h, 'mascot'), {
      name: 'Neige',
      collar: 'red',
    });
    await set(h.maelle);
    expect(await evening(17)).toEqual([
      '🐾 Neige : Une dépense à noter, ou rien aujourd’hui ?',
    ]);
    await travel(e2e, '2026-11-18T10:00:00Z', h.maelle);
    expect((await set(h.maelle, { mascot: false })).status).toBe(200);
    expect(await evening(18)).toEqual([CHECK_IN]);
  });

  it('follows the member’s time zone', async () => {
    await set(h.maelle);
    await e2e.db.execute(
      sql`UPDATE push_device SET time_zone = 'America/New_York'`,
    );
    expect(await evening(17)).toEqual([]);
    expect(await at('2026-11-18T00:10:00Z')).toEqual([CHECK_IN]);
  });

  it('says nothing once the partner checked in, to a Viewer, or when the streak is hidden', async () => {
    await set(h.maelle);
    await set(h.victor);
    await set(h.fabien, { streak: false });
    await travel(e2e, '2026-11-16T12:00:00Z', h.fabien);
    const res = await as(e2e, h.fabien).put(
      habitsUrl(h, 'check-ins/2026-11-16'),
      {},
    );
    expect(res.status).toBe(200);
    expect(await evening(16)).toEqual([]);
    expect(await evening(17)).toHaveLength(1);
  });

  it('slows to one a week without an answer', async () => {
    await set(h.maelle);
    const days: number[] = [];
    for (let d = 16; d <= 26; d++)
      if ((await evening(d)).length > 0) days.push(d);
    expect(days).toEqual([16, 17, 18, 25]);
  });

  it('puts the review first, twice at most', async () => {
    await changeStatus(e2e, h, NOV, 'activate');
    await set(h.maelle);
    expect(await evening(27)).toEqual([REVIEW]);
    expect(await evening(28)).toEqual([REVIEW]);
    expect(await evening(29)).toEqual([CHECK_IN]);
  });

  it('counts late payments without naming them', async () => {
    await e2e.db.execute(sql`
      INSERT INTO recurring_txn_rule (id, budget_id, label, amount_minor, currency, day_of_month, payment_method,
        series_id, starts_on, active, created_at, updated_at)
      SELECT gen_random_uuid(), budget_id, 'Loyer', 95000, 'EUR', 5, 'transfer', series_id, '2026-11-01', true, now(), now()
      FROM budget_line WHERE label = 'Loyer'`);
    await set(h.maelle);
    const [text] = await evening(17);
    expect(text).toBe('🐾 1 transaction à noter aujourd’hui');
    // The text only: a random identifier may contain these digits.
    const [{ title, body }] = e2e.pushes.sent;
    expect(title + body).not.toMatch(/Loyer|950|Maison/);
  });

  it('stays silent on the day of a recap', async () => {
    await set(h.maelle);
    await as(e2e, h.maelle).put(habitsUrl(h, 'recap-preference'), {
      enabled: true,
    });
    await changeStatus(e2e, h, NOV, 'activate', 'close');
    expect(await evening(16)).toEqual([]);
    expect(await evening(17)).toEqual([CHECK_IN]);
  });

  it('sends one push to a member of two budgets', async () => {
    await set(h.maelle);
    await e2e.db.execute(sql`
      WITH b AS (INSERT INTO budget (id, name, currency, time_zone, created_at)
        VALUES (gen_random_uuid(), 'Deux', 'EUR', 'Europe/Paris', now()) RETURNING id),
      r AS (INSERT INTO budget_month_start_rule SELECT (jsonb_populate_record(s, jsonb_build_object('id', gen_random_uuid(), 'budget_id', b.id))).*
        FROM b, budget_month_start_rule s LIMIT 1),
      m AS (INSERT INTO membership SELECT (jsonb_populate_record(x, jsonb_build_object('id', gen_random_uuid(), 'budget_id', b.id))).*
        FROM b, membership x WHERE x.id = ${h.m} RETURNING id)
      INSERT INTO habit_preference (membership_id, nudges, updated_at) SELECT id, true, now() FROM m`);
    expect(await evening(17)).toHaveLength(1);
  });
});
