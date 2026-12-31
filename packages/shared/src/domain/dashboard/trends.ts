import { addDays, type BudgetMonth, daysBetween, type LocalDate } from '../budget-month';
import { permille } from '../tracking/actuals';
import { computeFigures } from './figures';
import { countedTxns, hidePrivate } from './private';
import type { DashStatus, FiguresInput } from './types';

export interface TrendMonth extends FiguresInput {
  period: BudgetMonth;
}

export interface CategoryChange {
  categoryId: string;
  current: bigint;
  previous: bigint;
  /** Null = nothing spent in the comparison period ("new"). */
  permille: number | null;
}

export interface Trends {
  months: {
    start: LocalDate;
    end: LocalDate;
    status: DashStatus;
    planned: bigint;
    spent: bigint;
    countedIncome: bigint;
    saved: bigint;
  }[];
  changes: CategoryChange[];
  /** Elapsed days compared for a month in progress; null when full months are compared. */
  comparedDays: number | null;
}

const MAX_CHANGES = 3;

/** Spending per category on the first `days` days of a month (or all of it), as `viewer` may see it. */
function spentByCategory(month: TrendMonth, days: number | null, viewer: string): Map<string, bigint> {
  const before = days === null ? null : addDays(month.period.start, days);
  // Cut by date first: once hidden, a private transaction has no date left.
  const cut = before === null ? month : { ...month, txns: month.txns.filter((t) => t.date < before) };
  const seen = hidePrivate(cut, viewer);
  const categoryOf = new Map(seen.lines.map((l) => [l.id, l.categoryId]));
  const out = new Map<string, bigint>();
  for (const t of countedTxns(seen))
    for (const p of t.parts) {
      const category = p.lineId === null ? null : categoryOf.get(p.lineId);
      if (category) out.set(category, (out.get(category) ?? 0n) + p.amount);
    }
  return out;
}

/**
 * Up to 6 months ending with the one shown, oldest first, and what changed since the previous one
 * (FR-024). Takes complete months: other members' private lines count in the totals and never in
 * the category changes (FR-033).
 */
export function computeTrends(months: readonly TrendMonth[], today: LocalDate, viewer: string): Trends {
  const current = months.at(-1);
  const previous = months.at(-2);
  const inProgress = !!current && today >= current.period.start && today < current.period.end;
  const comparedDays = inProgress ? daysBetween(current.period.start, today) + 1 : null;
  let changes: CategoryChange[] = [];
  // Only the month just before is comparable: a skipped month gives no change.
  if (current && previous && addDays(previous.period.end, 1) === current.period.start) {
    const now = spentByCategory(current, comparedDays, viewer);
    const then = spentByCategory(previous, comparedDays, viewer);
    const size = (c: CategoryChange) => (c.current > c.previous ? c.current - c.previous : c.previous - c.current);
    changes = [...new Set([...now.keys(), ...then.keys()])]
      .map((categoryId): CategoryChange => {
        const a = now.get(categoryId) ?? 0n;
        const b = then.get(categoryId) ?? 0n;
        return { categoryId, current: a, previous: b, permille: b > 0n ? permille(a - b, b) : null };
      })
      .filter((c) => c.current !== c.previous)
      .sort((a, b) => (size(a) !== size(b) ? (size(a) > size(b) ? -1 : 1) : a.categoryId < b.categoryId ? -1 : 1))
      .slice(0, MAX_CHANGES);
  }
  return {
    months: months.map((m) => {
      const { household } = computeFigures(m);
      return {
        start: m.period.start,
        end: m.period.end,
        status: m.status,
        planned: household.planned,
        spent: household.spent,
        countedIncome: household.countedIncome,
        saved: household.saved,
      };
    }),
    changes,
    comparedDays,
  };
}
