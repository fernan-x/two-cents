import { GROUPS, type Group } from '../planning/types';
import { lineActuals, permille, type TrackingResult } from '../tracking/actuals';
import type { Totals } from '../tracking/types';
import { countedTxns } from './private';
import type { DashLine, DashTx, FiguresInput } from './types';

export type CategoryKind = 'category' | 'uncategorized' | 'unassigned' | 'private';

export interface CategoryTotals {
  kind: CategoryKind;
  categoryId: string | null;
  planned: bigint;
  actual: bigint;
  notTrackedCount: number;
}

/** 004 group totals, with hidden private lines added to the personal group. */
export function groupTotals(input: FiguresInput, tracking: TrackingResult): { group: Group; totals: Totals }[] {
  return GROUPS.map((group) => {
    const t = { ...tracking.groups[group] };
    if (group === 'personal')
      for (const p of input.privates) {
        t.plannedAll += p.planned;
        t.plannedTracked += p.plannedTracked;
        t.actual += p.actual ?? 0n;
        t.notTrackedCount += p.notTrackedCount;
      }
    t.difference = t.actual - t.plannedTracked;
    t.differencePermille = permille(t.difference, t.plannedTracked);
    return { group, totals: t };
  });
}

/**
 * Planned and actual per category (FR-019), largest first, then the uncategorized, unassigned and
 * private rows. All rows together add up to the month's totals.
 */
export function categoryTotals(input: FiguresInput): CategoryTotals[] {
  const { byLine, unassigned } = lineActuals(countedTxns(input));
  const rows = new Map<string | null, CategoryTotals>();
  for (const l of input.lines) {
    const row = rows.get(l.categoryId) ?? {
      kind: l.categoryId === null ? 'uncategorized' : 'category',
      categoryId: l.categoryId,
      planned: 0n,
      actual: 0n,
      notTrackedCount: 0,
    };
    row.planned += l.planned;
    const actual = byLine.get(l.id)?.actual;
    if (actual === undefined) row.notTrackedCount += 1;
    else row.actual += actual;
    rows.set(l.categoryId, row);
  }
  const uncategorized = rows.get(null);
  rows.delete(null);
  const size = (c: CategoryTotals) => (c.actual > c.planned ? c.actual : c.planned);
  const out = [...rows.values()].sort((a, b) =>
    size(a) !== size(b) ? (size(a) > size(b) ? -1 : 1) : a.categoryId! < b.categoryId! ? -1 : 1,
  );
  if (uncategorized) out.push(uncategorized);
  if (unassigned.txnCount > 0)
    out.push({ kind: 'unassigned', categoryId: null, planned: 0n, actual: unassigned.actual, notTrackedCount: 0 });
  if (input.privates.length > 0)
    out.push({
      kind: 'private',
      categoryId: null,
      planned: input.privates.reduce((s, p) => s + p.planned, 0n),
      actual: input.privates.reduce((s, p) => s + (p.actual ?? 0n), 0n),
      notTrackedCount: input.privates.reduce((s, p) => s + p.notTrackedCount, 0),
    });
  return out;
}

const TOP_UNPLANNED = 3;
const RECENT = 5;

/** Newest first; ids are time-ordered, so they settle ties within a day. */
const newestFirst = (a: DashTx, b: DashTx) => (a.date !== b.date ? (a.date > b.date ? -1 : 1) : a.id > b.id ? -1 : 1);

export interface UnplannedShare {
  amount: bigint;
  /** Null when nothing (or less than nothing) was spent (FR-020). */
  permille: number | null;
  top: DashTx[];
}

export function unplannedShare(input: FiguresInput): UnplannedShare {
  let amount = 0n;
  let all = 0n;
  for (const t of input.txns) {
    all += t.amount;
    if (!t.isPlanned) amount += t.amount;
  }
  for (const p of input.privates) {
    all += p.spentAll;
    amount += p.unplanned;
  }
  return {
    amount,
    permille: all > 0n ? permille(amount, all) : null,
    top: input.txns
      .filter((t) => !t.isPlanned && t.amount > 0n)
      .sort((a, b) => (a.amount !== b.amount ? (a.amount > b.amount ? -1 : 1) : newestFirst(a, b)))
      .slice(0, TOP_UNPLANNED),
  };
}

/** The latest transactions of the month, or of one member: paid by them, or on their personal lines (FR-003, FR-023). */
export function recentFor(txns: readonly DashTx[], lines: readonly DashLine[], membershipId: string | null): DashTx[] {
  const own = new Set(lines.filter((l) => l.ownerMembershipId === membershipId).map((l) => l.id));
  const mine = (t: DashTx) =>
    membershipId === null ||
    (t.payer.kind === 'member' && t.payer.membershipId === membershipId) ||
    t.parts.some((p) => p.lineId !== null && own.has(p.lineId));
  return txns.filter(mine).sort(newestFirst).slice(0, RECENT);
}
