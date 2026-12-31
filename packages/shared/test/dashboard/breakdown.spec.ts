import fc from 'fast-check';
import { type Figure, figureBreakdown } from '../../src/domain/dashboard/breakdown';
import { computeDashboard, type DashboardResult } from '../../src/domain/dashboard/dashboard';
import { hidePrivate } from '../../src/domain/dashboard/private';
import type { DashboardInput } from '../../src/domain/dashboard/types';
import { FABIEN, MAELLE, november, on, tx, withLine } from '../fixtures/novembre-2026-dashboard';
import { buildMonth, monthArb } from './month-arb';

/** Every tappable figure of a dashboard, with the amount it shows. */
function figures(input: DashboardInput, d: DashboardResult): [Figure, bigint][] {
  const h = d.figures.household;
  return [
    [{ type: 'income' }, h.countedIncome],
    [{ type: 'other_income' }, h.otherIncome],
    [{ type: 'planned' }, h.planned],
    [{ type: 'spent' }, h.spent],
    [{ type: 'left_over' }, h.leftOver],
    [{ type: 'savings', side: 'planned', membershipId: null }, h.plannedSavings],
    [{ type: 'savings', side: 'saved', membershipId: null }, h.saved],
    [{ type: 'unplanned' }, d.unplanned.amount],
    ...d.groups.flatMap((g): [Figure, bigint][] => [
      [{ type: 'group', group: g.group, side: 'planned' }, g.totals.plannedAll],
      [{ type: 'group', group: g.group, side: 'actual' }, g.totals.actual],
    ]),
    ...d.categories.flatMap((c): [Figure, bigint][] => [
      [{ type: 'category', kind: c.kind, categoryId: c.categoryId, side: 'planned' }, c.planned],
      [{ type: 'category', kind: c.kind, categoryId: c.categoryId, side: 'actual' }, c.actual],
    ]),
    ...d.figures.members.flatMap((m): [Figure, bigint][] => [
      [{ type: 'whats_left', membershipId: m.membershipId }, m.whatsLeft],
      [{ type: 'transfer', membershipId: m.membershipId }, m.transferPlanned],
      [{ type: 'personal_spent', membershipId: m.membershipId }, m.personalSpent],
      [{ type: 'savings', side: 'planned', membershipId: m.membershipId }, m.plannedSavings],
      [{ type: 'savings', side: 'saved', membershipId: m.membershipId }, m.saved],
    ]),
  ];
}

describe('figure breakdowns (FR-011, SC-004)', () => {
  it('every breakdown adds up to its figure, for every viewer', () => {
    fc.assert(
      fc.property(monthArb, (raw) => {
        const full = buildMonth(raw);
        for (const viewer of [full.members[0].membershipId, null]) {
          const input = hidePrivate(full, viewer);
          for (const [figure, amount] of figures(input, computeDashboard(input))) {
            const b = figureBreakdown(figure, input);
            expect({ figure, total: b.total }).toEqual({ figure, total: amount });
            expect(b.rows.reduce((s, r) => s + r.amount, 0n)).toBe(b.total);
          }
        }
      }),
      { numRuns: 1000 },
    );
  });

  it('the projection says whether each line counts for its planned or actual amount', () => {
    const b = figureBreakdown({ type: 'left_over' }, november({ txns: [on('line:Courses', 'a', 42000n), tx({ id: 'b', amount: 100n })] }));
    const row = (id: string) => b.rows.find((r) => r.id === id);
    expect(row('line:Courses')).toMatchObject({ kind: 'line', amount: -42000n, basis: 'actual' });
    expect(row('line:Loyer')).toMatchObject({ amount: -190000n, basis: 'planned' });
    expect(row('b')).toMatchObject({ kind: 'transaction', amount: -100n });
    expect(b.rows.filter((r) => r.kind === 'income')).toHaveLength(2);
  });

  it("another member's private lines form one row without a label", () => {
    const lines = withLine('line:Psy:maelle', { isPrivate: true }).map((l) => (l.id === 'line:Spotify:maelle' ? { ...l, isPrivate: true } : l));
    const b = figureBreakdown({ type: 'whats_left', membershipId: MAELLE }, hidePrivate(november({ lines }), FABIEN));
    expect(b.rows.filter((r) => r.kind === 'private')).toEqual([
      { kind: 'private', id: `private:${MAELLE}`, label: null, membershipId: MAELLE, amount: -7250n },
    ]);
    expect(b.total).toBe(-684n);
  });
});
