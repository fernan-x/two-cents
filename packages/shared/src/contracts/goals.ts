import { z } from 'zod';
import { MAX_AMOUNT_MINOR } from '../domain/money';
import { AmountMinor, LocalDate, SignedAmountMinor, TrimmedText } from './budgets';

/** Spec 006 US5: shared savings goals (contracts/rest-api.md). Household totals only (FR-001). */

const Bounded = AmountMinor.refine((v) => BigInt(v) <= MAX_AMOUNT_MINOR, 'amount too large');
const Target = Bounded.refine((v) => BigInt(v) > 0n, 'must be above 0');
const Lines = z
  .array(z.uuid())
  .max(80)
  .refine((ids) => new Set(ids).size === ids.length, 'each line once');

export const GoalView = z.object({
  id: z.uuid(),
  name: z.string(),
  targetMinor: AmountMinor,
  targetDate: LocalDate.nullable(),
  startingMinor: AmountMinor,
  savedMinor: SignedAmountMinor,
  permille: z.number().int().nonnegative(),
  archived: z.boolean(),
  version: z.number().int(),
  /** Series of the linked recurring lines. */
  lineSeriesIds: z.array(z.uuid()),
});
export type GoalView = z.infer<typeof GoalView>;

/** A savings line that is not private. `editable`: the caller may link or unlink it. */
export const GoalLine = z.object({
  seriesId: z.uuid(),
  label: z.string(),
  goalId: z.uuid().nullable(),
  editable: z.boolean(),
});
export type GoalLine = z.infer<typeof GoalLine>;

export const GoalsView = z.object({ currency: z.string(), goals: z.array(GoalView), lines: z.array(GoalLine) });
export type GoalsView = z.infer<typeof GoalsView>;

export const CreateGoalRequest = z.object({
  name: TrimmedText(1, 60),
  targetMinor: Target,
  targetDate: LocalDate.nullable().optional(),
  startingMinor: Bounded.optional(),
  lineSeriesIds: Lines.optional(),
});
export type CreateGoalRequest = z.infer<typeof CreateGoalRequest>;

export const UpdateGoalRequest = CreateGoalRequest.partial().extend({
  expectedVersion: z.number().int().min(1),
  archived: z.boolean().optional(),
});
export type UpdateGoalRequest = z.infer<typeof UpdateGoalRequest>;

/** Who changed what, newest first (FR-029); kept after a goal is deleted. */
export const GoalChangeView = z.object({
  id: z.uuid(),
  goalName: z.string(),
  /** Null = a former member who asked to be forgotten. */
  actorMembershipId: z.uuid().nullable(),
  action: z.enum(['created', 'updated', 'deleted']),
  changes: z.array(z.object({ field: z.string(), old: z.string().nullable(), new: z.string().nullable() })),
  createdAt: z.iso.datetime(),
});
export type GoalChangeView = z.infer<typeof GoalChangeView>;
export const GoalHistoryResponse = z.object({ changes: z.array(GoalChangeView) });
export type GoalHistoryResponse = z.infer<typeof GoalHistoryResponse>;
