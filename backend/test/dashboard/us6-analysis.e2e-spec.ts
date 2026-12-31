import { dashboard } from '../support/dashboard';
import { createE2eApp, type E2eApp } from '../support/e2e-app';
import { monthUrl, seedHousehold, type Household } from '../support/planning';
import {
  NOV,
  recordTxn,
  seedNovemberLines,
  txnBody,
} from '../support/tracking';
import { as } from '../support/users';

/** US6, SC-003: the dashboard and the tracking screen say the same thing. */
describe('dashboard analysis', () => {
  let e2e: E2eApp;
  let h: Household;
  beforeAll(async () => {
    e2e = await createE2eApp();
    await e2e.reset();
    h = await seedHousehold(e2e);
  });
  afterAll(() => e2e.close());

  it('equals GET tracking for groups, envelopes, month and balances', async () => {
    const L = await seedNovemberLines(e2e, h);
    const member = (membershipId: string) => ({ kind: 'member', membershipId });
    const txns: [typeof h.fabien, object][] = [
      [
        h.fabien,
        {
          amountMinor: '12000',
          parts: [
            { lineId: L.courses, amountMinor: '8000' },
            { lineId: L.maison, amountMinor: '4000' },
          ],
        },
      ],
      [
        h.maelle,
        {
          amountMinor: '9000',
          payer: member(h.m),
          parts: [
            { lineId: L.psy, amountMinor: '6000' },
            { lineId: null, amountMinor: '3000' },
          ],
        },
      ],
      [
        h.fabien,
        {
          amountMinor: '-500',
          payer: member(h.f),
          parts: [{ lineId: L.courses, amountMinor: '-500' }],
        },
      ],
      [h.fabien, { label: 'Fleurs', amountMinor: '2500' }],
    ];
    for (const [user, body] of txns)
      await recordTxn(e2e, h, user, txnBody(body));

    for (const user of [h.fabien, h.maelle]) {
      const d = await dashboard(e2e, h, user);
      const t = (await as(e2e, user).get(monthUrl(h, NOV, '/tracking'))).body;
      expect(d.groups).toEqual(t.groups);
      expect(d.household.plannedMinor).toBe(t.month.plannedAll);
      expect(d.household.spentMinor).toBe(t.month.actual);
      for (const e of d.envelopes) {
        const line = t.lines.find(
          (l: { lineId: string }) => l.lineId === e.lineId,
        );
        expect(line.envelope).toMatchObject({
          spent: e.spent,
          remaining: e.remaining,
          over: e.over,
          progressPermille: e.progressPermille,
          level: e.level,
        });
      }
      expect(
        d.alerts
          .filter((a: { type: string }) => a.type === 'balance')
          .map(({ type: _type, ...b }: { type: string }) => b),
      ).toEqual(t.balances);
      const sum = (key: string) =>
        d.categories
          .reduce(
            (s: bigint, c: Record<string, string>) => s + BigInt(c[key]),
            0n,
          )
          .toString();
      expect(sum('plannedMinor')).toBe(d.household.plannedMinor);
      expect(sum('actualMinor')).toBe(d.household.spentMinor);
    }
    const his = await dashboard(e2e, h, h.fabien);
    expect(his.recent).toHaveLength(3);
    expect(his.unplanned.top[0].label).toBe('Fleurs');
  });
});
