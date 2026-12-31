import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { sql } from 'drizzle-orm';
import { createE2eApp, type E2eApp } from '../support/e2e-app';
import { seedHousehold } from '../support/planning';

const BODY = readFileSync(
  join(__dirname, '../../drizzle/0009_habits.sql'),
  'utf8',
);

/** The streak of existing budgets starts with the feature; new budgets have no limit (R3). */
describe('habits migration', () => {
  let e2e: E2eApp;
  beforeAll(async () => {
    e2e = await createE2eApp();
    await e2e.reset();
  });
  afterAll(() => e2e.close());

  it('dates existing budgets only, and changes no enum', async () => {
    await seedHousehold(e2e);
    const since = async () =>
      (
        await e2e.db.execute<{ set: boolean }>(
          sql`SELECT habits_since IS NOT NULL AS set FROM budget`,
        )
      ).rows;
    expect(await since()).toEqual([{ set: false }]);
    const step = BODY.split('--> statement-breakpoint').find((s) =>
      s.trim().startsWith('UPDATE'),
    )!;
    await e2e.db.execute(sql.raw(step));
    expect(await since()).toEqual([{ set: true }]);
    expect(BODY).not.toMatch(/ALTER TYPE|CREATE TYPE/);
  });

  it('refuses a nudge hour at night', async () => {
    await expect(
      e2e.db
        .execute(sql`INSERT INTO habit_preference (membership_id, nudge_hour, updated_at)
        SELECT id, 22, now() FROM membership LIMIT 1`),
    ).rejects.toThrow();
  });
});
