/** Dashboard types (spec 005 data-model.md). Money is always bigint minor units. */
import type { LocalDate } from '../budget-month';
import type { Kind, PlanIncome, PlanMember } from '../planning/types';
import type { Balance, TrackLine, Tx } from '../tracking/types';

export interface DashLine extends TrackLine {
  label: string;
  seriesId: string;
  kind: Kind;
  categoryId: string | null;
}

export interface DashTx extends Tx {
  label: string;
}

export interface DashIncome extends PlanIncome {
  id: string;
  label: string | null;
}

/**
 * The part of a hidden transaction that is not on a private line. A transaction can be split between
 * a private line and a shared one; the shared line's actual is visible to everyone, so its part must
 * still be counted (research R2).
 */
export interface OtherPart {
  lineId: string | null;
  amount: bigint;
  /** The member whose personal spending it is, for an unassigned, non-shared part. */
  personalOf: string | null;
}

/** One member's private lines and their transactions, summed: no label, id or category (research R2). */
export interface PrivateFigures {
  membershipId: string;
  planned: bigint;
  plannedTracked: bigint;
  /** Null = none tracked. */
  actual: bigint | null;
  projected: bigint;
  /** Actual on savings lines. */
  saved: bigint;
  plannedSavings: bigint;
  expenseActual: bigint;
  /** Whole amounts of the hidden transactions, for the unplanned share. */
  spentAll: bigint;
  unplanned: bigint;
  lineCount: number;
  notTrackedCount: number;
  savingsNotTrackedCount: number;
  otherParts: OtherPart[];
}

export type DashStatus = 'draft' | 'active' | 'closed';

export interface TransferMark {
  membershipId: string;
  amount: bigint;
  markedAt: string;
}

export interface ExpectedPayment {
  lineId: string;
  expectedOn: LocalDate;
}

/** What the core figures need. */
export interface FiguresInput {
  status: DashStatus;
  members: readonly PlanMember[];
  incomes: readonly DashIncome[];
  /** Lines the viewer may see. */
  lines: readonly DashLine[];
  /** Lines the viewer may not see, summed. */
  privates: readonly PrivateFigures[];
  txns: readonly DashTx[];
}

export interface DashboardInput extends FiguresInput {
  today: LocalDate;
  balances: readonly Balance[];
  transfers: readonly TransferMark[];
  expected: readonly ExpectedPayment[];
}

export type Alert =
  | { type: 'negative_plan'; membershipId: string; amount: bigint }
  | { type: 'envelope_over'; lineId: string; amount: bigint; permille: number }
  | { type: 'payment_missing'; lineId: string; amount: bigint; expectedOn: LocalDate }
  | { type: 'unplanned_high'; amount: bigint; permille: number }
  | { type: 'envelope_warning'; lineId: string; amount: bigint; permille: number }
  | { type: 'balance'; from: string; to: string; amount: bigint };
