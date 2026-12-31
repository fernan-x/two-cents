import fc from 'fast-check';
import { computeFigures } from '../../src/domain/dashboard/figures';
import { hidePrivate } from '../../src/domain/dashboard/private';
import type { DashboardInput } from '../../src/domain/dashboard/types';
import { buildMonth, monthArb } from './month-arb';

/** SC-003: plain loops, no production helper. */
function oracle(input: DashboardInput) {
  const actual: Record<string, bigint | null> = {};
  for (const l of input.lines) actual[l.id] = null;
  let unassigned = 0n;
  let spent = 0n;
  const personal: Record<string, bigint> = {};
  for (const m of input.members) personal[m.membershipId] = 0n;
  for (const t of input.txns) {
    spent += t.amount;
    const pieces = t.parts.length ? t.parts : [{ lineId: null, amount: t.amount }];
    for (const p of pieces) {
      if (p.lineId === null) {
        unassigned += p.amount;
        if (!t.isShared && t.payer.kind === 'member') personal[t.payer.membershipId] += p.amount;
      } else actual[p.lineId] = (actual[p.lineId] ?? 0n) + p.amount;
    }
  }
  let income = 0n;
  let other = 0n;
  const left: Record<string, bigint> = {};
  const transfer: Record<string, bigint> = {};
  for (const m of input.members) {
    left[m.membershipId] = 0n;
    transfer[m.membershipId] = 0n;
  }
  for (const i of input.incomes) {
    if (i.counts) {
      income += i.amount;
      left[i.membershipId] += i.amount;
    } else other += i.amount;
  }
  let planned = 0n;
  let used = 0n;
  let saved = 0n;
  let plannedSavings = 0n;
  let notTracked = 0;
  for (const l of input.lines) {
    planned += l.planned;
    const a = actual[l.id];
    if (a === null) notTracked++;
    if (input.status === 'closed') used += a === null ? l.planned : a;
    else used += a !== null && a > l.planned ? a : l.planned;
    if (l.kind === 'savings') {
      plannedSavings += l.planned;
      saved += a ?? 0n;
    } else if (l.ownerMembershipId) personal[l.ownerMembershipId] += a ?? 0n;
    for (const m of input.members) {
      const share = l.shares[m.membershipId] ?? 0n;
      left[m.membershipId] -= share;
      if (l.group !== 'personal') transfer[m.membershipId] += share;
    }
  }
  return { income, other, planned, spent, leftOver: income - used - unassigned, saved, plannedSavings, notTracked, left, transfer, personal };
}

describe('dashboard figures property (SC-003, R2)', () => {
  it('matches the oracle, for every viewer, on 1 000 random months', () => {
    fc.assert(
      fc.property(monthArb, (raw) => {
        const input = buildMonth(raw);
        const e = oracle(input);
        const f = computeFigures(input);
        expect(f.household).toMatchObject({
          countedIncome: e.income,
          otherIncome: e.other,
          planned: e.planned,
          spent: e.spent,
          leftOver: e.leftOver,
          saved: e.saved,
          plannedSavings: e.plannedSavings,
          notTrackedCount: e.notTracked,
        });
        let savedSum = 0n;
        for (const m of f.members) {
          expect(m.whatsLeft).toBe(e.left[m.membershipId]);
          expect(m.transferPlanned).toBe(e.transfer[m.membershipId]);
          expect(m.personalSpent).toBe(e.personal[m.membershipId]);
          savedSum += m.saved;
        }
        expect(savedSum).toBe(e.saved);
        // Each viewer, and a shared summary (null), gets exactly the same figures.
        for (const viewer of [...input.members.map((m) => m.membershipId), null]) {
          const seen = hidePrivate(input, viewer);
          expect(seen.lines.every((l) => !l.isPrivate || l.ownerMembershipId === viewer)).toBe(true);
          expect(computeFigures(seen)).toEqual(f);
        }
      }),
      { numRuns: 1000 },
    );
  });
});
