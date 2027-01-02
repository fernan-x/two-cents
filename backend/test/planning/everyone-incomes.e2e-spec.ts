import { createE2eApp, type E2eApp } from '../support/e2e-app';
import { removeMaelle } from '../support/former-member';
import {
  addIncome,
  addLine,
  createMonth,
  monthUrl,
  seedHousehold,
  type Household,
} from '../support/planning';
import { as, type TestUser } from '../support/users';

const OCT = '2026-10-01';
const NOV = '2026-11-01';
const DEC = '2026-12-01';

/** Spec 008 US1: every editor sets everyone's incomes. */
describe("everyone's incomes", () => {
  let e2e: E2eApp;
  let h: Household;
  beforeAll(async () => {
    e2e = await createE2eApp();
  });
  afterAll(() => e2e.close());
  beforeEach(async () => {
    await e2e.reset();
    h = await seedHousehold(e2e);
    await createMonth(e2e, h, NOV);
  });

  const month = async (user: TestUser, start = NOV) =>
    (await as(e2e, user).get(monthUrl(h, start))).body;
  const incomeOf = (detail: any, owner: string) =>
    detail.incomes.filter((i: any) => i.membershipId === owner);

  it('adds an income for someone else, which divides proportional lines again', async () => {
    await addIncome(e2e, h, h.fabien, NOV, '300000');
    await addLine(e2e, h, h.fabien, NOV, {
      group: 'recurring_shared',
      kind: 'expense',
      label: 'Loyer',
      split: { mode: 'proportional' },
      amount: { entry: 'total', totalMinor: '100000' },
    });
    const detail = await addIncome(e2e, h, h.fabien, NOV, '100000', {
      membershipId: h.m,
      label: 'Salaire',
    });
    expect(incomeOf(detail, h.m)).toMatchObject([
      {
        label: 'Salaire',
        amountMinor: '100000',
        isPrimary: true,
        position: 0,
        editable: true,
      },
    ]);
    expect(
      Object.fromEntries(
        detail.lines[0].shares.map((s: any) => [s.membershipId, s.amountMinor]),
      ),
    ).toEqual({ [h.f]: '75000', [h.m]: '25000' });
    expect(incomeOf(await month(h.maelle), h.m)).toMatchObject([
      { amountMinor: '100000', editable: true },
    ]);
  });

  it('changes and deletes in both directions, without changing whose it is', async () => {
    for (const [editor, owner] of [
      [h.fabien, h.m],
      [h.maelle, h.f],
    ] as const) {
      const added = await addIncome(e2e, h, editor, NOV, '200000', {
        membershipId: owner,
      });
      const income = incomeOf(added, owner)[0];
      const changed = await as(e2e, editor).patch(
        monthUrl(h, NOV, `/incomes/${income.id}`),
        { expectedVersion: 1, amountMinor: '210000', membershipId: h.v },
      );
      expect(changed.status).toBe(200);
      expect(incomeOf(changed.body, owner)).toMatchObject([
        { amountMinor: '210000', version: 2 },
      ]);
      const stale = await as(e2e, editor).patch(
        monthUrl(h, NOV, `/incomes/${income.id}`),
        { expectedVersion: 1, amountMinor: '1' },
      );
      expect(stale.status).toBe(409);
      expect(stale.body).toMatchObject({
        error: 'STALE_STATE',
        current: { amountMinor: '210000' },
      });
      const removed = await as(e2e, editor).delete(
        monthUrl(h, NOV, `/incomes/${income.id}?expectedVersion=2`),
      );
      expect(removed.status).toBe(200);
      expect(incomeOf(removed.body, owner)).toEqual([]);
    }
    const history = await as(e2e, h.maelle).get(
      monthUrl(h, NOV, '/history?all=true'),
    );
    expect(
      history.body.changes.find(
        (c: any) => c.action === 'updated' && c.entity === 'income',
      ),
    ).toMatchObject({
      actor: { displayName: 'Maëlle' },
      owner: { displayName: 'Fabien' },
      changes: [{ field: 'amountMinor', old: '200000', new: '210000' }],
    });
  });

  it("confirms one person's incomes; without a person, the caller's", async () => {
    await addIncome(e2e, h, h.fabien, NOV, '300000');
    await addIncome(e2e, h, h.maelle, NOV, '200000');
    const dec = await createMonth(e2e, h, DEC, { kind: 'previous' });
    expect([...dec.flags.incomesToConfirm].sort()).toEqual([h.f, h.m].sort());
    const url = monthUrl(h, DEC, '/incomes/confirm');
    const theirs = await as(e2e, h.fabien).post(url, { membershipId: h.m });
    expect(theirs.status).toBe(200);
    expect(theirs.body.flags.incomesToConfirm).toEqual([h.f]);
    // As older apps do: no body at all.
    const mine = await as(e2e, h.fabien).post(url);
    expect(mine.status).toBe(200);
    expect(mine.body.flags.incomesToConfirm).toEqual([]);
  });

  it('means the caller when no person is given', async () => {
    const detail = await addIncome(e2e, h, h.maelle, NOV, '200000');
    expect(incomeOf(detail, h.m)).toHaveLength(1);
  });

  it('refuses viewers, outsiders, people who do not count, and closed months', async () => {
    const detail = await addIncome(e2e, h, h.fabien, NOV, '200000', {
      membershipId: h.m,
    });
    const url = monthUrl(h, NOV, `/incomes/${incomeOf(detail, h.m)[0].id}`);
    const attempts = (user: TestUser) => [
      as(e2e, user).post(monthUrl(h, NOV, '/incomes'), {
        amountMinor: '1',
        membershipId: h.m,
      }),
      as(e2e, user).patch(url, { expectedVersion: 1, amountMinor: '1' }),
      as(e2e, user).delete(`${url}?expectedVersion=1`),
      as(e2e, user).post(monthUrl(h, NOV, '/incomes/confirm'), {
        membershipId: h.m,
      }),
    ];
    for (const res of await Promise.all(attempts(h.victor)))
      expect(res.status).toBe(403);
    for (const res of await Promise.all(attempts(h.olivia)))
      expect(res.status).toBe(404);
    for (const membershipId of [h.v, '00000000-0000-7000-8000-00000000dead']) {
      const res = await as(e2e, h.fabien).post(monthUrl(h, NOV, '/incomes'), {
        amountMinor: '1',
        membershipId,
      });
      expect(res.body.error).toBe('INVALID_MONTH');
    }
    expect((await month(h.victor)).incomes).toMatchObject([
      { amountMinor: '200000', version: 1, editable: false },
    ]);

    for (const action of ['activate', 'close'])
      await as(e2e, h.fabien).post(monthUrl(h, NOV, '/status'), { action });
    for (const res of await Promise.all(attempts(h.fabien)))
      expect(res.body.error).toBe('MONTH_CLOSED');
    expect((await month(h.fabien)).incomes[0].editable).toBe(false);
  });

  it('leaves the incomes of someone who left as they are', async () => {
    await createMonth(e2e, h, OCT);
    const detail = await addIncome(e2e, h, h.maelle, OCT, '200000');
    await removeMaelle(e2e, h);
    const after = await month(h.fabien, OCT);
    expect(incomeOf(after, h.m)).toMatchObject([{ editable: false }]);
    const url = monthUrl(h, OCT, `/incomes/${incomeOf(detail, h.m)[0].id}`);
    for (const res of [
      await as(e2e, h.fabien).patch(url, {
        expectedVersion: 1,
        amountMinor: '1',
      }),
      await as(e2e, h.fabien).delete(`${url}?expectedVersion=1`),
      await as(e2e, h.fabien).post(monthUrl(h, OCT, '/incomes'), {
        amountMinor: '1',
        membershipId: h.m,
      }),
    ])
      expect(res.body.error).toBe('NOT_INCOME_OWNER');
  });
});
