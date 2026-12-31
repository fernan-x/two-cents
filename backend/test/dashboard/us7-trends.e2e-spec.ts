import { TrendsView } from '@two-cents/shared/contracts';
import { changeStatus, dashboard } from '../support/dashboard';
import { createE2eApp, type E2eApp } from '../support/e2e-app';
import {
  addIncome,
  addLine,
  createMonth,
  monthUrl,
  personal,
  seedHousehold,
  shared,
  type Household,
} from '../support/planning';
import { recordTxn, txnBody } from '../support/tracking';
import { as, type TestUser } from '../support/users';

/** US7: past months and trends (FR-004, FR-024, FR-025). */
describe('dashboard trends and past months', () => {
  let e2e: E2eApp;
  let h: Household;
  beforeAll(async () => {
    e2e = await createE2eApp();
  });
  afterAll(() => e2e.close());
  beforeEach(async () => {
    await e2e.reset();
    h = await seedHousehold(e2e);
  });

  const trends = (user: TestUser, start: string, etag = '') =>
    as(e2e, user)
      .get(monthUrl(h, start, '/dashboard/trends'))
      .set('If-None-Match', etag);

  it('covers the 6 months ending with the one asked, and changes with any of them', async () => {
    const starts = [4, 5, 6, 7, 8, 9, 10].map(
      (m) => `2026-${String(m).padStart(2, '0')}-01`,
    );
    for (const s of starts) await createMonth(e2e, h, s);
    const res = await trends(h.fabien, '2026-10-01');
    expect(res.status).toBe(200);
    expect(TrendsView.parse(res.body)).toEqual(res.body);
    expect(
      res.body.months.map((m: { monthStart: string }) => m.monthStart),
    ).toEqual(starts.slice(1));
    const etag = res.headers.etag;
    expect((await trends(h.fabien, '2026-10-01', etag)).status).toBe(304);
    await addIncome(e2e, h, h.fabien, '2026-05-01', '100000');
    const after = await trends(h.fabien, '2026-10-01', etag);
    expect(after.status).toBe(200);
    expect(after.body.months[0].countedIncomeMinor).toBe('100000');
    expect((await trends(h.fabien, '2026-03-01')).body.error).toBe(
      'MONTH_NOT_FOUND',
    );
  });

  it('names the categories that changed most, without private ones', async () => {
    const add = async (name: string) =>
      (
        await as(e2e, h.fabien).post(`/v1/budgets/${h.budgetId}/categories`, {
          name,
        })
      ).body.id as string;
    const resto = await add('Sorties');
    const secret = await add('Secret');
    for (const [start, day, amount] of [
      ['2026-09-01', '2026-09-30', '20000'],
      ['2026-10-01', '2026-10-02', '28000'],
    ]) {
      await createMonth(e2e, h, start);
      const first = await addLine(e2e, h, h.fabien, start, {
        ...shared('recurring_shared', 'Restaurants', {
          [h.m]: '10000',
          [h.f]: '10000',
        }),
        categoryId: resto,
      });
      const second = await addLine(e2e, h, h.maelle, start, {
        ...personal(h.m, 'Psy', '6000'),
        isPrivate: true,
        categoryId: secret,
      });
      await recordTxn(
        e2e,
        h,
        h.fabien,
        txnBody({
          date: day,
          amountMinor: amount,
          parts: [{ lineId: first.lines[0].id, amountMinor: amount }],
        }),
      );
      if (start === '2026-10-01')
        await recordTxn(
          e2e,
          h,
          h.maelle,
          txnBody({
            date: day,
            amountMinor: '90000',
            payer: { kind: 'member', membershipId: h.m },
            parts: [
              {
                lineId: second.lines.find(
                  (l: { label: string }) => l.label === 'Psy',
                ).id,
                amountMinor: '90000',
              },
            ],
          }),
        );
    }
    const his = (await trends(h.fabien, '2026-10-01')).body;
    expect(his.comparedDays).toBeNull();
    expect(his.changes).toEqual([
      {
        categoryId: resto,
        currentMinor: '28000',
        previousMinor: '20000',
        permille: 400,
      },
    ]);
    expect(his.months[1].spentMinor).toBe('118000');
    const hers = (await trends(h.maelle, '2026-10-01')).body;
    expect(hers.changes[0]).toMatchObject({
      categoryId: secret,
      permille: null,
    });
  });

  it('a Closed month equals the summary frozen when it was closed', async () => {
    await createMonth(e2e, h, '2026-10-01');
    await addIncome(e2e, h, h.fabien, '2026-10-01', '299000');
    await addLine(
      e2e,
      h,
      h.fabien,
      '2026-10-01',
      shared('recurring_shared', 'Loyer', { [h.m]: '95000', [h.f]: '95000' }),
    );
    await changeStatus(e2e, h, '2026-10-01', 'activate', 'close');
    const d = await dashboard(e2e, h, h.fabien, '2026-10-01');
    const { summary } = (await as(e2e, h.fabien).get(monthUrl(h, '2026-10-01')))
      .body;
    expect(d.status).toBe('closed');
    expect(d.household).toMatchObject({
      countedIncomeMinor: summary.household.countedIncomeMinor,
      plannedMinor: summary.household.plannedMinor,
      leftOverMinor: summary.household.whatsLeftMinor,
    });
    for (const m of summary.members)
      expect(
        d.members.find(
          (x: { membershipId: string }) => x.membershipId === m.membershipId,
        ),
      ).toMatchObject({
        whatsLeftMinor: m.whatsLeftMinor,
        transfer: { plannedMinor: m.transferMinor },
      });
  });
});
