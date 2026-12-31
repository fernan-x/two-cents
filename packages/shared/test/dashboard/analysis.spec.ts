import fc from 'fast-check';
import { computeDashboard } from '../../src/domain/dashboard/dashboard';
import { hidePrivate } from '../../src/domain/dashboard/private';
import { computeTracking } from '../../src/domain/tracking/actuals';
import { FABIEN, MAELLE, november, on, tx, withLine } from '../fixtures/novembre-2026-dashboard';
import { buildMonth, monthArb } from './month-arb';

describe('analysis (FR-019 to FR-023)', () => {
  it('category and group rows add up to the month, and groups equal the tracking screen', () => {
    fc.assert(
      fc.property(monthArb, (raw) => {
        const input = buildMonth(raw);
        const tracking = computeTracking({ lines: input.lines, txns: input.txns });
        for (const viewer of [...input.members.map((m) => m.membershipId), null]) {
          const d = computeDashboard(hidePrivate(input, viewer));
          expect(d.groups).toEqual([
            { group: 'personal', totals: tracking.groups.personal },
            { group: 'recurring_shared', totals: tracking.groups.recurring_shared },
            { group: 'one_off_shared', totals: tracking.groups.one_off_shared },
          ]);
          const sum = (pick: (c: (typeof d.categories)[number]) => bigint) => d.categories.reduce((s, c) => s + pick(c), 0n);
          expect(sum((c) => c.planned)).toBe(d.figures.household.planned);
          expect(sum((c) => c.actual)).toBe(d.figures.household.spent);
          expect(d.categories.reduce((s, c) => s + c.notTrackedCount, 0)).toBe(d.figures.household.notTrackedCount);
          let unplanned = 0n;
          let all = 0n;
          for (const t of input.txns) {
            all += t.amount;
            if (!t.isPlanned) unplanned += t.amount;
          }
          expect(d.unplanned.amount).toBe(unplanned);
          expect(d.unplanned.permille === null).toBe(all <= 0n);
        }
      }),
      { numRuns: 1000 },
    );
  });

  it('150 € unplanned out of 1 000 € is 15 %; no share when nothing was spent', () => {
    const d = computeDashboard(november({ txns: [on('line:Loyer', 'a', 85000n), tx({ id: 'b', amount: 15000n })] }));
    expect(d.unplanned).toMatchObject({ amount: 15000n, permille: 150 });
    expect(computeDashboard(november()).unplanned.permille).toBeNull();
    expect(computeDashboard(november({ txns: [tx({ id: 'a', amount: -100n })] })).unplanned.permille).toBeNull();
  });

  it('lists the 3 largest unplanned and the 5 latest transactions, without hidden ones', () => {
    const txns = [1, 2, 3, 4, 5, 6].map((n) => tx({ id: `t${n}`, amount: BigInt(n * 100), date: `2026-11-0${n}` }));
    const secret = on('line:Psy:maelle', 'secret', 99999n, { isPlanned: false, date: '2026-11-09' });
    const input = november({ lines: withLine('line:Psy:maelle', { isPrivate: true }), txns: [...txns, secret] });
    const seen = computeDashboard(hidePrivate(input, FABIEN));
    expect(seen.unplanned.top.map((t) => t.id)).toEqual(['t6', 't5', 't4']);
    expect(seen.recent.map((t) => t.id)).toEqual(['t6', 't5', 't4', 't3', 't2']);
    const own = computeDashboard(hidePrivate(input, MAELLE));
    expect(own.unplanned.top[0].id).toBe('secret');
    expect(own.recent[0].id).toBe('secret');
  });

  it("a member's recent transactions are those they paid or on their personal lines", () => {
    const by = (membershipId: string) => ({ payer: { kind: 'member', membershipId } }) as const;
    const d = computeDashboard(
      november({ txns: [tx({ id: 'paid', amount: 1n, ...by(MAELLE) }), on('line:Psy:maelle', 'line', 1n), tx({ id: 'joint', amount: 1n }), tx({ id: 'his', amount: 1n, ...by(FABIEN) })] }),
    );
    const recent = (id: string) => d.members.find((m) => m.membershipId === id)!.recent.map((t) => t.id).sort();
    expect(recent(MAELLE)).toEqual(['line', 'paid']);
    expect(recent(FABIEN)).toEqual(['his']);
  });

  it('gives uncategorized, unassigned and private spending their own row', () => {
    const lines = november().lines.map((l) =>
      l.id === 'line:Courses' ? { ...l, categoryId: 'food' } : l.id === 'line:Psy:maelle' ? { ...l, isPrivate: true, categoryId: 'health' } : l,
    );
    const d = computeDashboard(hidePrivate(november({ lines, txns: [on('line:Courses', 'a', 100n), tx({ id: 'b', amount: 50n })] }), FABIEN));
    expect(d.categories.map((c) => [c.kind, c.categoryId])).toEqual([
      ['category', 'food'],
      ['uncategorized', null],
      ['unassigned', null],
      ['private', null],
    ]);
  });
});
