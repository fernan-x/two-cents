import { z } from 'zod';
import { AmountMinor, LocalDate, SignedAmountMinor } from './budgets';
import { MonthStatus } from './months';
import { EnvelopeView, TotalsView } from './tracking';
import { Payer } from './transactions';

/** Spec 005: the month dashboard, trends, transfer marks and recap preference (contracts/rest-api.md). */

const Permille = z.number().int();
const Count = z.number().int().nonnegative();

export const PlanInvite = z.object({
  /** The most recent earlier month with lines, or null. */
  copyFrom: LocalDate.nullable(),
  canCreate: z.boolean(),
});
export type PlanInvite = z.infer<typeof PlanInvite>;

export const RecentTxn = z.object({
  id: z.uuid(),
  date: LocalDate,
  label: z.string(),
  amountMinor: SignedAmountMinor,
  payer: Payer,
  lineId: z.uuid().nullable(),
});
export type RecentTxn = z.infer<typeof RecentTxn>;

export const DashboardAlert = z.discriminatedUnion('type', [
  z.object({ type: z.literal('negative_plan'), membershipId: z.uuid(), amountMinor: AmountMinor }),
  z.object({ type: z.literal('envelope_over'), lineId: z.uuid(), amountMinor: AmountMinor, permille: Permille }),
  z.object({ type: z.literal('payment_missing'), lineId: z.uuid(), amountMinor: AmountMinor, expectedOn: LocalDate }),
  z.object({ type: z.literal('unplanned_high'), amountMinor: AmountMinor, permille: Permille }),
  z.object({ type: z.literal('envelope_warning'), lineId: z.uuid(), amountMinor: AmountMinor, permille: Permille }),
  z.object({ type: z.literal('balance'), from: z.uuid(), to: z.uuid(), amountMinor: AmountMinor }),
]);
export type DashboardAlert = z.infer<typeof DashboardAlert>;

/** Another member's private lines, summed: totals only (research R2). */
export const PrivateFiguresView = z.object({
  membershipId: z.uuid(),
  plannedMinor: AmountMinor,
  plannedTrackedMinor: AmountMinor,
  actualMinor: SignedAmountMinor.nullable(),
  projectedMinor: SignedAmountMinor,
  savedMinor: SignedAmountMinor,
  plannedSavingsMinor: AmountMinor,
  expenseActualMinor: SignedAmountMinor,
  spentAllMinor: SignedAmountMinor,
  unplannedMinor: SignedAmountMinor,
  lineCount: Count,
  notTrackedCount: Count,
  savingsNotTrackedCount: Count,
  /** Parts of hidden transactions on lines everyone sees. */
  otherParts: z.array(
    z.object({ lineId: z.uuid().nullable(), amountMinor: SignedAmountMinor, personalOf: z.uuid().nullable() }),
  ),
});
export type PrivateFiguresView = z.infer<typeof PrivateFiguresView>;

export const TransferView = z.object({
  plannedMinor: AmountMinor,
  /** The amount when it was ticked; null = not done. */
  doneMinor: AmountMinor.nullable(),
  doneAt: z.iso.datetime().nullable(),
});
export type TransferView = z.infer<typeof TransferView>;

export const DashboardMember = z.object({
  membershipId: z.uuid(),
  countedIncomeMinor: AmountMinor,
  whatsLeftMinor: SignedAmountMinor,
  overrun: z.boolean(),
  transfer: TransferView,
  personalSpentMinor: SignedAmountMinor,
  plannedSavingsMinor: AmountMinor,
  savedMinor: SignedAmountMinor,
  savingsNotTrackedCount: Count,
  recent: z.array(RecentTxn),
});
export type DashboardMember = z.infer<typeof DashboardMember>;

export const DashboardEnvelope = EnvelopeView.omit({ subItems: true }).extend({
  lineId: z.uuid(),
  label: z.string(),
  plannedMinor: AmountMinor,
});
export type DashboardEnvelope = z.infer<typeof DashboardEnvelope>;

export const DashboardCategory = z.object({
  kind: z.enum(['category', 'uncategorized', 'unassigned', 'private']),
  categoryId: z.uuid().nullable(),
  plannedMinor: AmountMinor,
  actualMinor: SignedAmountMinor,
  notTrackedCount: Count,
});
export type DashboardCategory = z.infer<typeof DashboardCategory>;

export const Dashboard = z.object({
  state: z.literal('ready'),
  monthStart: LocalDate,
  monthEnd: LocalDate,
  status: MonthStatus,
  /** Same value as the ETag. */
  tag: z.string(),
  /** The budget's local date when the figures were computed. */
  asOf: LocalDate,
  currency: z.string(),
  /** Set when the month exists without any line. */
  planInvite: PlanInvite.nullable(),
  household: z.object({
    countedIncomeMinor: AmountMinor,
    otherIncomeMinor: AmountMinor,
    plannedMinor: AmountMinor,
    spentMinor: SignedAmountMinor,
    notTrackedCount: Count,
    /** Projected at month end; final when Closed. */
    leftOverMinor: SignedAmountMinor,
    plannedSavingsMinor: AmountMinor,
    plannedSavingsPermille: Permille.nullable(),
    /** Also the savings part of `spentMinor`. */
    savedMinor: SignedAmountMinor,
    savedPermille: Permille.nullable(),
    savingsNotTrackedCount: Count,
  }),
  members: z.array(DashboardMember),
  alerts: z.array(DashboardAlert),
  envelopes: z.array(DashboardEnvelope),
  envelopesWithinBudget: Count,
  groups: z.array(z.object({ group: z.enum(['personal', 'recurring_shared', 'one_off_shared']), totals: TotalsView })),
  categories: z.array(DashboardCategory),
  unplanned: z.object({ amountMinor: SignedAmountMinor, permille: Permille.nullable(), top: z.array(RecentTxn) }),
  recent: z.array(RecentTxn),
  privates: z.array(PrivateFiguresView),
  expected: z.array(z.object({ lineId: z.uuid(), expectedOn: LocalDate })),
});
export type Dashboard = z.infer<typeof Dashboard>;

export const NoPlan = z.object({
  state: z.literal('no_plan'),
  monthStart: LocalDate,
  monthEnd: LocalDate,
  tag: z.string(),
  invite: PlanInvite,
});
export type NoPlan = z.infer<typeof NoPlan>;

export const DashboardResponse = z.discriminatedUnion('state', [NoPlan, Dashboard]);
export type DashboardResponse = z.infer<typeof DashboardResponse>;

export const TrendsView = z.object({
  tag: z.string(),
  months: z.array(
    z.object({
      monthStart: LocalDate,
      monthEnd: LocalDate,
      status: MonthStatus,
      plannedMinor: AmountMinor,
      spentMinor: SignedAmountMinor,
      countedIncomeMinor: AmountMinor,
      savedMinor: SignedAmountMinor,
    }),
  ),
  changes: z.array(
    z.object({
      categoryId: z.uuid(),
      currentMinor: SignedAmountMinor,
      previousMinor: SignedAmountMinor,
      /** Null = new this month. */
      permille: Permille.nullable(),
    }),
  ),
  comparedDays: z.number().int().positive().nullable(),
});
export type TrendsView = z.infer<typeof TrendsView>;

/** The planned transfer the member saw when ticking "Transfer done" (research R8). */
export const TransferMarkRequest = z.object({ amountMinor: AmountMinor });
export type TransferMarkRequest = z.infer<typeof TransferMarkRequest>;
export const TransferMarkResponse = z.object({ doneMinor: AmountMinor, doneAt: z.iso.datetime() });
export type TransferMarkResponse = z.infer<typeof TransferMarkResponse>;

export const RecapPreference = z.object({ enabled: z.boolean() });
export type RecapPreference = z.infer<typeof RecapPreference>;
