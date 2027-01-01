import { sql } from 'drizzle-orm';
import { createE2eApp, type E2eApp } from '../support/e2e-app';
import { habitsUrl } from '../support/habits';
import {
  addLine,
  createMonth,
  personal,
  seedHousehold,
  type Household,
} from '../support/planning';
import { NOV } from '../support/tracking';
import { as } from '../support/users';

const p95 = (ms: number[]) =>
  [...ms].sort((a, b) => a - b)[Math.floor(ms.length * 0.95) - 1];

/** The streak is recomputed on every read (R1): 3 years at 300 transactions a month stay fast. */
describe('habits performance', () => {
  let e2e: E2eApp;
  let h: Household;

  beforeAll(async () => {
    e2e = await createE2eApp();
    await e2e.reset();
    h = await seedHousehold(e2e);
    await createMonth(e2e, h, NOV);
    // 10 800 entries over 1 080 days, each with its history record; 200 more deleted this week.
    await e2e.db.execute(sql`
      INSERT INTO txn (id, budget_id, month_id, date, amount_minor, currency, is_refund, label, label_normalized,
        payer_membership_id, payment_method, is_planned, origin, created_at, updated_at)
      SELECT gen_random_uuid(), ${h.budgetId}, m.id, '2026-11-10', 1000, 'EUR', false, 'Achat', 'achat', ${h.f},
        'personal_card', true, 'quick_add', t.at, t.at
      FROM budget_month m, LATERAL (SELECT timestamptz '2026-11-16T08:00:00Z' - (i / 10) * interval '1 day' AS at
        FROM generate_series(0, 10799) i) t`);
    await e2e.db.execute(sql`
      INSERT INTO month_change (id, month_id, cause, entity, entity_id, action, changes, month_status, created_at)
      SELECT gen_random_uuid(), month_id, 'user', 'transaction', id, 'created', '[]', 'active', created_at FROM txn`);
    await e2e.db.execute(sql`
      WITH gone AS (SELECT gen_random_uuid() AS id, m.id AS month_id FROM budget_month m, generate_series(1, 200))
      INSERT INTO month_change (id, month_id, cause, entity, entity_id, action, changes, month_status, created_at)
      SELECT gen_random_uuid(), month_id, 'user', 'transaction', gone.id, a.action::change_action, '[]', 'active', a.at
      FROM gone, (VALUES ('created', timestamptz '2026-11-14T08:00:00Z'), ('deleted', timestamptz '2026-11-15T08:00:00Z')) a(action, at)`);
    // Every entry also fills a jar.
    const detail = await addLine(
      e2e,
      h,
      h.fabien,
      NOV,
      personal(h.f, 'Livret', '5000', 'savings'),
    );
    const { id, seriesId } = detail.lines[0];
    await e2e.db.execute(sql`
      INSERT INTO txn_part (id, txn_id, line_id, amount_minor, position)
      SELECT gen_random_uuid(), id, ${id}, amount_minor, 0 FROM txn`);
    const goal = await as(e2e, h.fabien).post(habitsUrl(h, 'goals'), {
      name: 'Travaux',
      targetMinor: '100000000',
      lineSeriesIds: [seriesId],
    });
    if (goal.status !== 201) throw new Error(`goal: ${goal.status}`);
  });
  afterAll(() => e2e.close());

  it('GET goals p95 < 200 ms', async () => {
    const times: number[] = [];
    for (let i = 0; i < 20; i++) {
      const t0 = performance.now();
      const res = await as(e2e, h.fabien).get(habitsUrl(h, 'goals'));
      times.push(performance.now() - t0);
      expect(res.body.goals[0].savedMinor).toBe('10800000');
    }
    process.stderr.write(`goals p95 ${p95(times)}\n`);
    expect(p95(times)).toBeLessThan(200);
  });

  it('GET habits p95 < 200 ms', async () => {
    const times: number[] = [];
    for (let i = 0; i < 20; i++) {
      const t0 = performance.now();
      const res = await as(e2e, h.fabien).get(habitsUrl(h));
      times.push(performance.now() - t0);
      expect(res.status).toBe(200);
      expect(res.body.streak.current).toBe(1080);
    }
    process.stderr.write(`p95 ${p95(times)}\n`);
    expect(p95(times)).toBeLessThan(200);
  });
});
