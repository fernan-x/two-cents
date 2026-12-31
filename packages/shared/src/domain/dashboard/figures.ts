import { splitByWeights } from '../planning/split';
import { computeMonthSummary, savingsRatePermille } from '../planning/summary';
import { byOrder, type PlanMember } from '../planning/types';
import { lineActuals, permille } from '../tracking/actuals';
import { countedTxns, personalUnassigned, projectedOf } from './private';
import type { FiguresInput } from './types';

export interface HouseholdFigures {
  countedIncome: bigint;
  otherIncome: bigint;
  planned: bigint;
  /** Month actual (004), unassigned included. */
  spent: bigint;
  notTrackedCount: number;
  /** Projected at month end, or final when Closed (FR-008). */
  leftOver: bigint;
  plannedSavings: bigint;
  plannedSavingsPermille: number | null;
  /** The part of `spent` on savings lines. */
  saved: bigint;
  savedPermille: number | null;
  savingsNotTrackedCount: number;
}

export interface MemberFigures {
  membershipId: string;
  countedIncome: bigint;
  whatsLeft: bigint;
  overrun: boolean;
  transferPlanned: bigint;
  personalSpent: bigint;
  plannedSavings: bigint;
  saved: bigint;
  savingsNotTrackedCount: number;
}

export interface Figures {
  household: HouseholdFigures;
  members: MemberFigures[];
}

/**
 * Divides what was saved on a line by its planned shares with the 003 remainder rule, equally when
 * every share is 0 (as balances do). A negative amount keeps its sign.
 */
export function splitActual(
  amount: bigint,
  shares: Readonly<Record<string, bigint>>,
  members: readonly PlanMember[],
): Map<string, bigint> {
  const ids = byOrder(members).map((m) => m.membershipId);
  if (ids.length === 0) return new Map();
  let weights = ids.map((id) => shares[id] ?? 0n);
  if (weights.every((w) => w === 0n)) weights = ids.map(() => 1n);
  const negative = amount < 0n;
  const parts = splitByWeights(negative ? -amount : amount, weights);
  return new Map(ids.map((id, k) => [id, negative ? -parts[k] : parts[k]]));
}

/**
 * Every headline and savings figure of the dashboard (research R1), built on the 003 summary and the
 * 004 actuals. The backend and the app both call it, so the same data gives the same cents.
 */
export function computeFigures(input: FiguresInput): Figures {
  const summary = computeMonthSummary({
    members: input.members,
    incomes: input.incomes,
    lines: input.lines.map((l) => ({ group: l.group, kind: l.kind, total: l.planned, shares: l.shares })),
    privateAggregates: input.privates.map((p) => ({ membershipId: p.membershipId, total: p.planned, savings: p.plannedSavings })),
  });
  const txns = countedTxns(input);
  const { byLine, unassigned } = lineActuals(txns);
  const personal = personalUnassigned(txns);
  const saved = new Map<string, bigint>();
  const savingsNotTracked = new Map<string, number>();
  const add = <K>(map: Map<K, bigint>, key: K, amount: bigint) => map.set(key, (map.get(key) ?? 0n) + amount);

  let spent = unassigned.actual;
  let projected = unassigned.actual;
  let householdSaved = 0n;
  let notTrackedCount = 0;
  let savingsNotTrackedCount = 0;

  for (const l of input.lines) {
    const actual = byLine.get(l.id)?.actual ?? null;
    projected += projectedOf(input.status, l.planned, actual);
    if (actual === null) {
      notTrackedCount += 1;
      if (l.kind === 'savings') {
        savingsNotTrackedCount += 1;
        for (const m of input.members)
          if (l.group === 'personal' ? l.ownerMembershipId === m.membershipId : true)
            savingsNotTracked.set(m.membershipId, (savingsNotTracked.get(m.membershipId) ?? 0) + 1);
      }
      continue;
    }
    spent += actual;
    if (l.kind === 'savings') {
      householdSaved += actual;
      if (l.ownerMembershipId) add(saved, l.ownerMembershipId, actual);
      else for (const [id, part] of splitActual(actual, l.shares, input.members)) add(saved, id, part);
    } else if (l.ownerMembershipId) add(personal, l.ownerMembershipId, actual);
  }

  for (const p of input.privates) {
    spent += p.actual ?? 0n;
    projected += p.projected;
    householdSaved += p.saved;
    notTrackedCount += p.notTrackedCount;
    savingsNotTrackedCount += p.savingsNotTrackedCount;
    add(saved, p.membershipId, p.saved);
    add(personal, p.membershipId, p.expenseActual);
    savingsNotTracked.set(p.membershipId, (savingsNotTracked.get(p.membershipId) ?? 0) + p.savingsNotTrackedCount);
  }

  const { countedIncome, otherIncome, planned, savings } = summary.household;
  return {
    household: {
      countedIncome,
      otherIncome,
      planned,
      spent,
      notTrackedCount,
      leftOver: countedIncome - projected,
      plannedSavings: savings,
      plannedSavingsPermille: savingsRatePermille(savings, countedIncome),
      saved: householdSaved,
      savedPermille: countedIncome > 0n ? permille(householdSaved, countedIncome) : null,
      savingsNotTrackedCount,
    },
    members: summary.members.map((m) => ({
      membershipId: m.membershipId,
      countedIncome: m.countedIncome,
      whatsLeft: m.whatsLeft,
      overrun: m.overrun,
      transferPlanned: m.transfer,
      personalSpent: personal.get(m.membershipId) ?? 0n,
      plannedSavings: m.savings,
      saved: saved.get(m.membershipId) ?? 0n,
      savingsNotTrackedCount: savingsNotTracked.get(m.membershipId) ?? 0,
    })),
  };
}
