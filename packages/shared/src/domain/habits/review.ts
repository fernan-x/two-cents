import { addDays, type LocalDate } from '../budget-month';
import { splitByWeights } from '../planning';

/** The review opens this many days before the month ends (FR-012). */
export const REVIEW_OPENS_DAYS_BEFORE_END = 3;
/** "What drifted" stays short enough for a 5-minute talk (FR-013). */
export const MAX_DRIFTS = 5;

export function isReviewable(
  month: { status: 'draft' | 'active' | 'closed'; periodEnd: LocalDate },
  today: LocalDate,
): boolean {
  return month.status === 'active' && today >= addDays(month.periodEnd, -REVIEW_OPENS_DAYS_BEFORE_END);
}

export interface ReviewInput {
  envelopes: readonly { lineId: string; label: string; plannedMinor: string; spentMinor: string | null }[];
  unplanned: readonly { id: string; label: string; amountMinor: string; lineId: string | null }[];
  privateLineIds: ReadonlySet<string>;
}

export interface ReviewSummary {
  /** Envelopes within budget, most left first. */
  wentWell: { lineId: string; label: string; leftMinor: string }[];
  /** Envelopes over plan (by how much) and unplanned spending, largest first. */
  drifted: { kind: 'envelope' | 'unplanned'; id: string; label: string; amountMinor: string }[];
}

const bySize = (a: bigint, b: bigint) => (a === b ? 0 : a > b ? -1 : 1);

/**
 * What the couple looks at together (FR-013). Everything private is removed, the reader's own
 * included: both people look at the same screen (FR-016).
 */
export function reviewSummary(input: ReviewInput): ReviewSummary {
  const shown = input.envelopes.filter((e) => !input.privateLineIds.has(e.lineId) && e.spentMinor !== null);
  const left = (e: (typeof shown)[number]) => BigInt(e.plannedMinor) - BigInt(e.spentMinor!);
  return {
    wentWell: shown
      .filter((e) => left(e) >= 0n)
      .sort((a, b) => bySize(left(a), left(b)))
      .map((e) => ({ lineId: e.lineId, label: e.label, leftMinor: left(e).toString() })),
    drifted: [
      ...shown
        .filter((e) => left(e) < 0n)
        .map((e) => ({ kind: 'envelope' as const, id: e.lineId, label: e.label, amountMinor: (-left(e)).toString() })),
      ...input.unplanned
        .filter((t) => BigInt(t.amountMinor) > 0n && !(t.lineId !== null && input.privateLineIds.has(t.lineId)))
        .map((t) => ({ kind: 'unplanned' as const, id: t.id, label: t.label, amountMinor: t.amountMinor })),
    ]
      .sort((a, b) => bySize(BigInt(a.amountMinor), BigInt(b.amountMinor)))
      .slice(0, MAX_DRIFTS),
  };
}

type AdjustedAmount =
  | { entry: 'total'; totalMinor: string }
  | { entry: 'shares'; shares: { membershipId: string; amountMinor: string }[] };

/**
 * A line's new amount from a new total (research R5). A custom split keeps its proportions, with
 * spec 003's remainder rule; `memberOrder` settles ties. Other splits recompute from the total.
 */
export function adjustedAmount(
  line: { splitMode: string | null; shares: Readonly<Record<string, bigint>> },
  total: bigint,
  memberOrder: readonly string[],
): AdjustedAmount {
  if (line.splitMode !== 'custom') return { entry: 'total', totalMinor: total.toString() };
  const weights = memberOrder.map((id) => line.shares[id] ?? 0n);
  const parts = splitByWeights(total, weights.some((w) => w > 0n) ? weights : weights.map(() => 1n));
  return {
    entry: 'shares',
    shares: memberOrder.map((membershipId, i) => ({ membershipId, amountMinor: parts[i].toString() })),
  };
}
