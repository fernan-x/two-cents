import { sql } from 'drizzle-orm';
import { seedMember } from '../support/budgets';
import { changeStatus, dashboard } from '../support/dashboard';
import { createE2eApp, type E2eApp } from '../support/e2e-app';
import {
  addLine,
  monthUrl,
  seedHousehold,
  seedNovembre2026,
  shared,
  type Household,
} from '../support/planning';
import { NOV } from '../support/tracking';
import { as, signUpUser, type TestUser } from '../support/users';

/** US4: "Transfer done" (FR-012, FR-013). */
describe('transfer marks', () => {
  let e2e: E2eApp;
  let h: Household;
  const url = () => monthUrl(h, NOV, '/transfers/me');
  const tick = (user: TestUser, amountMinor: string) =>
    as(e2e, user).put(url(), { amountMinor });
  const transferOf = async (id: string) =>
    (await dashboard(e2e, h, h.fabien)).members.find(
      (m: { membershipId: string }) => m.membershipId === id,
    ).transfer;
  const history = async () =>
    (await as(e2e, h.fabien).get(monthUrl(h, NOV, '/history?all=true'))).body
      .changes as {
      entity: string;
      action: string;
      changes: { field: string; old: string | null; new: string | null }[];
    }[];
  const marks = async () =>
    (await history()).filter((c) => c.changes[0]?.field === 'transferDone');

  beforeAll(async () => {
    e2e = await createE2eApp();
  });
  afterAll(() => e2e.close());
  beforeEach(async () => {
    await e2e.reset();
    h = await seedHousehold(e2e);
    await seedNovembre2026(e2e, h);
  });

  it('is ticked by its member, seen by the partner, and keeps the amount', async () => {
    const res = await tick(h.maelle, '186252');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      doneMinor: '186252',
      doneAt: '2026-11-16T10:00:00.000Z',
    });
    expect(await transferOf(h.m)).toEqual({
      plannedMinor: '186252',
      ...res.body,
    });
    expect((await transferOf(h.f)).doneMinor).toBeNull();

    await addLine(
      e2e,
      h,
      h.fabien,
      NOV,
      shared('one_off_shared', 'Sapin', { [h.m]: '1000', [h.f]: '1000' }),
    );
    expect(await transferOf(h.m)).toMatchObject({
      plannedMinor: '187252',
      doneMinor: '186252',
    });
    expect((await tick(h.maelle, '187252')).status).toBe(200);
    expect(await transferOf(h.m)).toMatchObject({ doneMinor: '187252' });

    expect((await as(e2e, h.maelle).delete(url())).status).toBe(204);
    expect(await transferOf(h.m)).toMatchObject({
      doneMinor: null,
      doneAt: null,
    });
    expect(await marks()).toMatchObject([
      { changes: [{ old: '187252', new: null }] },
      { changes: [{ old: '186252', new: '187252' }] },
      {
        entity: 'month',
        action: 'updated',
        changes: [{ old: null, new: '186252' }],
      },
    ]);
    const n = await e2e.db.execute<{ n: string }>(
      sql`SELECT count(*) AS n FROM txn`,
    );
    expect(Number(n.rows[0].n)).toBe(0);
  });

  it('unticking what was not ticked changes nothing', async () => {
    expect((await as(e2e, h.maelle).delete(url())).status).toBe(204);
    expect(await marks()).toEqual([]);
  });

  it('refuses an amount that is no longer the planned one', async () => {
    const res = await tick(h.maelle, '186251');
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('STALE_STATE');
    expect((await transferOf(h.m)).doneMinor).toBeNull();
  });

  it('refuses someone who does not contribute to that month', async () => {
    const late = await signUpUser(e2e, { firstName: 'Zoé' });
    await seedMember(
      e2e,
      h.budgetId,
      late,
      'member',
      new Date('2026-12-05T10:00:00Z'),
    );
    for (const res of [
      await tick(late, '0'),
      await as(e2e, late).delete(url()),
    ]) {
      expect(res.status).toBe(403);
      expect(res.body.error).toBe('NOT_CONTRIBUTING');
    }
    expect((await tick(h.victor, '0')).body.error).toBe('FORBIDDEN');
  });

  it('refuses a Closed month', async () => {
    await changeStatus(e2e, h, NOV, 'activate', 'close');
    for (const res of [
      await tick(h.maelle, '186252'),
      await as(e2e, h.maelle).delete(url()),
    ])
      expect(res.body.error).toBe('MONTH_CLOSED');
  });
});
