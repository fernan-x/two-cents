import { dashboard, travel } from '../support/dashboard';
import { createE2eApp, type E2eApp } from '../support/e2e-app';
import {
  addIncome,
  createMonth,
  seedHousehold,
  type Household,
} from '../support/planning';
import {
  NOV,
  type NovemberLines,
  recordTxn,
  seedNovemberLines,
  txnBody,
} from '../support/tracking';

type Alerts = { type: string; lineId?: string; expectedOn?: string }[];

/** US3: what needs attention (FR-014 to FR-018). */
describe('dashboard alerts and envelopes', () => {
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
    await addIncome(e2e, h, h.fabien, NOV, '300000');
  });

  it('orders alerts and gives each envelope its bar', async () => {
    await recordTxn(
      e2e,
      h,
      h.fabien,
      txnBody({
        amountMinor: '42000',
        parts: [{ lineId: L.courses, amountMinor: '42000' }],
      }),
    );
    await recordTxn(
      e2e,
      h,
      h.fabien,
      txnBody({
        amountMinor: '10200',
        payer: { kind: 'member', membershipId: h.f },
        parts: [{ lineId: L.animalerie, amountMinor: '10200' }],
      }),
    );
    const d = await dashboard(e2e, h, h.fabien);
    expect((d.alerts as Alerts).map((a) => a.type)).toEqual([
      'negative_plan',
      'envelope_over',
      'envelope_warning',
      'balance',
    ]);
    expect(d.envelopes).toMatchObject([
      { label: 'Courses', spent: '42000', over: '2000', level: 'over' },
      { label: 'Animalerie', spent: '10200', level: 'warning' },
    ]);
    expect(d.envelopesWithinBudget).toBe(1);
  });

  it('reports a missing payment from last month’s day, by the date alone', async () => {
    // Next month, copied from November so the series match.
    await recordTxn(
      e2e,
      h,
      h.fabien,
      txnBody({
        date: '2026-11-05',
        amountMinor: '95000',
        parts: [{ lineId: L.loyer, amountMinor: '95000' }],
      }),
    );
    await createMonth(e2e, h, '2026-12-01', { kind: 'previous' });
    const missing = async (now: string) => {
      await travel(e2e, now, h.fabien);
      const d = await dashboard(e2e, h, h.fabien, '2026-12-01');
      return (d.alerts as Alerts).filter((a) => a.type === 'payment_missing');
    };
    expect(await missing('2026-12-08T10:00:00Z')).toEqual([]);
    expect(await missing('2026-12-09T10:00:00Z')).toMatchObject([
      { expectedOn: '2026-12-05', amountMinor: '95000' },
    ]);
  });
});
