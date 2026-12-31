import { dashboard } from '../support/dashboard';
import { createE2eApp, type E2eApp } from '../support/e2e-app';
import {
  addLine,
  monthUrl,
  personal,
  seedHousehold,
  type Household,
} from '../support/planning';
import {
  NOV,
  recordTxn,
  seedNovemberLines,
  txnBody,
} from '../support/tracking';
import { as } from '../support/users';

/** FR-033, SC-009: another member's private lines reach nobody else, in any form but totals. */
describe('dashboard privacy', () => {
  let e2e: E2eApp;
  let h: Household;
  beforeAll(async () => {
    e2e = await createE2eApp();
    await e2e.reset();
    h = await seedHousehold(e2e);
  });
  afterAll(() => e2e.close());

  it('leaks no label, id or category of a private line or its transactions', async () => {
    const L = await seedNovemberLines(e2e, h);
    const category = await as(e2e, h.fabien).post(
      `/v1/budgets/${h.budgetId}/categories`,
      { name: 'Thérapie' },
    );
    expect(category.status).toBe(201);
    const categoryId = category.body.id as string;
    const detail = await addLine(e2e, h, h.maelle, NOV, {
      ...personal(h.m, 'Cadeau surprise', '5000'),
      isPrivate: true,
      isEnvelope: true,
      categoryId,
    });
    const gift = detail.lines.find(
      (l: { label: string }) => l.label === 'Cadeau surprise',
    ).id as string;
    // A private envelope over budget, unplanned, and a private payment that is late.
    const secret = await recordTxn(
      e2e,
      h,
      h.maelle,
      txnBody({
        label: 'Bijouterie',
        amountMinor: '7000',
        isPlanned: false,
        payer: { kind: 'member', membershipId: h.m },
        parts: [{ lineId: gift, amountMinor: '7000' }],
      }),
    );
    const psy = detail.lines.find((l: { id: string }) => l.id === L.psy);
    const rule = await as(e2e, h.maelle).post(
      `/v1/budgets/${h.budgetId}/recurring-transactions`,
      {
        label: 'Consultation',
        amountMinor: '6000',
        dayOfMonth: 1,
        payer: { kind: 'member', membershipId: h.m },
        paymentMethod: 'personal_card',
        seriesId: psy.seriesId,
        startsOn: '2026-11-01',
      },
    );
    expect(rule.status).toBe(201);

    const hers = await dashboard(e2e, h, h.maelle);
    expect(JSON.stringify(hers)).toContain('Cadeau surprise');
    expect(JSON.stringify(hers.expected)).toContain(L.psy);
    for (const user of [h.fabien, h.victor]) {
      for (const rest of ['/dashboard', '/dashboard/trends']) {
        const res = await as(e2e, user).get(monthUrl(h, NOV, rest));
        expect(res.status).toBe(200);
        const text = JSON.stringify(res.body);
        for (const s of [
          'Cadeau surprise',
          'Bijouterie',
          'Psy',
          'Consultation',
          gift,
          L.psy,
          secret.id,
          categoryId,
        ])
          expect({ rest, s, found: text.includes(s) }).toEqual({
            rest,
            s,
            found: false,
          });
      }
    }
  });
});
