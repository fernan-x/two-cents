import { DashboardResponse } from '@two-cents/shared/contracts';
import { dashboard, travel } from '../support/dashboard';
import { createE2eApp, type E2eApp } from '../support/e2e-app';
import {
  addLine,
  createMonth,
  monthUrl,
  personal,
  seedHousehold,
  seedNovembre2026,
  type Household,
} from '../support/planning';
import {
  NOV,
  recordTxn,
  seedNovemberLines,
  txnBody,
} from '../support/tracking';
import { as } from '../support/users';

/** US1: the current month, for the household and each member (FR-001 to FR-010). */
describe('month dashboard', () => {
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

  it('gives the figures of the Novembre 2026 example', async () => {
    await seedNovembre2026(e2e, h);
    await recordTxn(e2e, h, h.fabien, txnBody({ amountMinor: '5000' }));
    e2e.clock.set('2026-11-12T10:00:00Z');
    const d = await dashboard(e2e, h, h.fabien);
    expect(DashboardResponse.parse(d)).toEqual(d);
    expect(d).toMatchObject({
      state: 'ready',
      monthStart: NOV,
      monthEnd: '2026-11-30',
      status: 'draft',
      asOf: '2026-11-12',
      currency: 'EUR',
      planInvite: null,
      household: {
        countedIncomeMinor: '499000',
        otherIncomeMinor: '16000',
        plannedMinor: '483868',
        spentMinor: '5000',
        leftOverMinor: '10132',
      },
    });
    const of = (id: string) =>
      d.members.find((m: { membershipId: string }) => m.membershipId === id);
    expect(of(h.m)).toMatchObject({ whatsLeftMinor: '-684', overrun: true });
    expect(of(h.m).transfer).toEqual({
      plannedMinor: '186252',
      doneMinor: null,
      doneAt: null,
    });
    expect(of(h.f)).toMatchObject({ whatsLeftMinor: '15816', overrun: false });
    expect(d.members).toHaveLength(2);
  });

  it('shows both members the same household figures when one has private lines', async () => {
    const L = await seedNovemberLines(e2e, h);
    await recordTxn(
      e2e,
      h,
      h.maelle,
      txnBody({
        payer: { kind: 'member', membershipId: h.m },
        parts: [{ lineId: L.psy, amountMinor: '4230' }],
      }),
    );
    const his = await dashboard(e2e, h, h.fabien);
    const hers = await dashboard(e2e, h, h.maelle);
    expect(his.household).toEqual(hers.household);
    expect(his.groups).toEqual(hers.groups);
    expect(his.privates).toHaveLength(1);
    expect(hers.privates).toEqual([]);
    const own = (d: { members: { recent?: unknown }[] }) =>
      d.members.map(({ recent: _recent, ...m }) => m);
    expect(own(his)).toEqual(own(hers));
  });

  it('answers 304 until something the dashboard shows changes', async () => {
    await seedNovemberLines(e2e, h);
    await createMonth(e2e, h, '2026-10-01');
    const url = monthUrl(h, NOV, '/dashboard');
    let etag = (await as(e2e, h.fabien).get(url)).headers.etag;
    const poll = () => as(e2e, h.fabien).get(url).set('If-None-Match', etag);
    const changed = async () => {
      const res = await poll();
      expect(res.status).toBe(200);
      expect(res.headers.etag).toBe(`"${res.body.tag}"`);
      etag = res.headers.etag;
      expect((await poll()).status).toBe(304);
    };
    expect((await poll()).status).toBe(304);
    // Another person never matches this tag: private lines differ.
    expect(
      (await as(e2e, h.maelle).get(url).set('If-None-Match', etag)).status,
    ).toBe(200);

    await recordTxn(e2e, h, h.maelle, txnBody());
    await changed();
    await addLine(e2e, h, h.fabien, NOV, personal(h.f, 'Escalade', '5500'));
    await changed();
    await addLine(
      e2e,
      h,
      h.fabien,
      '2026-10-01',
      personal(h.f, 'Escalade', '5500'),
    );
    await changed();
    const rule = await as(e2e, h.fabien).post(
      `/v1/budgets/${h.budgetId}/recurring-transactions`,
      {
        label: 'Loyer',
        amountMinor: '95000',
        dayOfMonth: 25,
        payer: { kind: 'joint' },
        paymentMethod: 'transfer',
        seriesId: null,
        startsOn: NOV,
      },
    );
    expect(rule.status).toBe(201);
    await changed();
    await travel(e2e, '2026-11-17T10:00:00Z', h.fabien);
    await changed();
  });

  it('refuses a date that starts no budget month', async () => {
    const res = await as(e2e, h.fabien).get(
      monthUrl(h, '2026-11-02', '/dashboard'),
    );
    expect(res.status).toBe(404);
    expect(res.body.error).toBe('MONTH_NOT_FOUND');
  });
});
