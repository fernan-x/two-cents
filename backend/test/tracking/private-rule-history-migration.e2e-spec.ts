import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { sql } from 'drizzle-orm';
import { createE2eApp, type E2eApp } from '../support/e2e-app';
import { monthUrl, seedHousehold, type Household } from '../support/planning';
import {
  NOV,
  type NovemberLines,
  seedNovemberLines,
} from '../support/tracking';
import { as, type TestUser } from '../support/users';

const BODY = readFileSync(
  join(__dirname, '../../drizzle/0012_private_rule_history.sql'),
  'utf8',
);

/** Spec 008 R5: entries written before the fix, when nothing was marked private. */
describe('private recurring expense history migration', () => {
  let e2e: E2eApp;
  let h: Household;
  let L: NovemberLines;
  beforeAll(async () => {
    e2e = await createE2eApp();
  });
  afterAll(() => e2e.close());
  beforeEach(async () => {
    await e2e.reset();
    h = await seedHousehold(e2e);
    L = await seedNovemberLines(e2e, h);
  });

  const rule = async (user: TestUser, label: string, lineId: string) => {
    const month = await as(e2e, user).get(monthUrl(h, NOV));
    const res = await as(e2e, user).post(
      `/v1/budgets/${h.budgetId}/recurring-transactions`,
      {
        label,
        amountMinor: '100',
        dayOfMonth: 20,
        payer: { kind: 'joint' },
        paymentMethod: 'transfer',
        seriesId: month.body.lines.find((l: { id: string }) => l.id === lineId)
          .seriesId,
        startsOn: NOV,
      },
    );
    expect(res.status).toBe(201);
    return res.body.id as string;
  };
  const rows = async () =>
    (
      await e2e.db.execute<{ label: string; priv: boolean; owner: string }>(
        sql`SELECT label_snapshot AS label, is_private AS priv, owner_membership_id AS owner
              FROM month_change WHERE entity = 'recurring_rule' ORDER BY label_snapshot, id`,
      )
    ).rows;

  it('hides the entries of kept and deleted rules on private lines, and only those', async () => {
    await rule(h.maelle, 'gardée', L.psy);
    const deleted = await rule(h.maelle, 'supprimée', L.psy);
    await as(e2e, h.maelle).delete(
      `/v1/budgets/${h.budgetId}/recurring-transactions/${deleted}?expectedVersion=1`,
    );
    await rule(h.fabien, 'commune', L.loyer);
    await rule(h.fabien, 'personnelle', L.phoneF);
    await e2e.db.execute(
      sql`UPDATE month_change SET is_private = false, owner_membership_id = NULL WHERE entity = 'recurring_rule'`,
    );

    await e2e.db.execute(sql.raw(BODY));
    const once = await rows();
    expect(once).toEqual([
      { label: 'commune', priv: false, owner: null },
      { label: 'gardée', priv: true, owner: h.m },
      { label: 'personnelle', priv: false, owner: null },
      { label: 'supprimée', priv: true, owner: h.m },
      { label: 'supprimée', priv: true, owner: h.m },
    ]);
    await e2e.db.execute(sql.raw(BODY));
    expect(await rows()).toEqual(once);
  });
});
