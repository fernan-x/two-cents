import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { sql } from 'drizzle-orm';
import { changeStatus } from '../support/dashboard';
import { createE2eApp, type E2eApp } from '../support/e2e-app';
import { createMonth, seedHousehold } from '../support/planning';

const BODY = readFileSync(
  join(__dirname, '../../drizzle/0008_dashboard.sql'),
  'utf8',
);

/** T011: months closed before spec 005 never send a recap (research R9). */
describe('dashboard migration', () => {
  let e2e: E2eApp;
  beforeAll(async () => {
    e2e = await createE2eApp();
    await e2e.reset();
  });
  afterAll(() => e2e.close());

  it('fills closed months and leaves the others empty', async () => {
    const h = await seedHousehold(e2e);
    await createMonth(e2e, h, '2026-10-01');
    await createMonth(e2e, h, '2026-11-01');
    await changeStatus(e2e, h, '2026-10-01', 'activate', 'close');
    await e2e.db.execute(sql`UPDATE budget_month SET recap_queued_at = NULL`);
    const step = BODY.split('--> statement-breakpoint').find((s) =>
      s.trim().startsWith('UPDATE'),
    )!;
    await e2e.db.execute(sql.raw(step));
    const rows = await e2e.db.execute<{ start: string; same: boolean | null }>(
      sql`SELECT period_start::text AS start, recap_queued_at = closed_at AS same
          FROM budget_month ORDER BY period_start`,
    );
    expect(rows.rows).toEqual([
      { start: '2026-10-01', same: true },
      { start: '2026-11-01', same: null },
    ]);
  });

  it('changes no enum', () => {
    expect(BODY).not.toMatch(/ALTER TYPE|CREATE TYPE/);
  });

  it('refuses a negative transfer', async () => {
    await expect(
      e2e.db.execute(sql`INSERT INTO member_transfer
        SELECT bm.id, m.id, -1, now() FROM budget_month bm, membership m LIMIT 1`),
    ).rejects.toThrow();
  });
});
