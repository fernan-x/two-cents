import { z } from 'zod';
import { AmountMinor, LocalDate } from './budgets';
import { Scope } from './lines';

/** Spec 006: logging streak, monthly review and each member's preferences (contracts/rest-api.md). */

export const HabitPreferences = z.object({
  streak: z.boolean(),
  badges: z.boolean(),
  nudges: z.boolean(),
  /** Local hour of the nudge; never at night (FR-026). */
  nudgeHour: z.number().int().min(9).max(20),
});
export type HabitPreferences = z.infer<typeof HabitPreferences>;

/** The same for every member, except `preferences`. Never says who did what (FR-001). */
export const HabitsView = z.object({
  today: LocalDate,
  streak: z.object({
    current: z.number().int().nonnegative(),
    best: z.number().int().nonnegative(),
    checkedInToday: z.boolean(),
    passUsedOn: LocalDate.nullable(),
  }),
  /** A past day left without an entry by a deletion, to confirm as "nothing spent" (FR-010). */
  correctableDay: LocalDate.nullable(),
  /** The oldest month ready for its review. */
  review: z.object({ monthStart: LocalDate, monthEnd: LocalDate }).nullable(),
  /** Months holding their badge, newest first. */
  reviewedMonths: z.array(LocalDate),
  preferences: HabitPreferences,
});
export type HabitsView = z.infer<typeof HabitsView>;

export const ReviewAdjustment = z.object({ seriesId: z.uuid(), totalMinor: AmountMinor, scope: Scope });
export type ReviewAdjustment = z.infer<typeof ReviewAdjustment>;

export const CompleteReviewRequest = z.object({
  /** The dashboard tag the couple saw. */
  tag: z.string().min(1).max(100),
  /** The next month's revision; null when it did not exist. */
  nextRevision: z.string().max(30).nullable(),
  adjustments: z
    .array(ReviewAdjustment)
    .max(80)
    .refine((a) => new Set(a.map((x) => x.seriesId)).size === a.length, 'one adjustment per line'),
});
export type CompleteReviewRequest = z.infer<typeof CompleteReviewRequest>;
