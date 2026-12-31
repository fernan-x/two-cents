import { z } from 'zod';
import { AmountMinor, LocalDate, TrimmedText } from './budgets';
import { Scope } from './lines';

/** Spec 006: logging streak, monthly review and each member's preferences (contracts/rest-api.md). */

export const HabitPreferences = z.object({
  /** An app from before the mascot does not send it. */
  mascot: z.boolean().default(true),
  streak: z.boolean(),
  badges: z.boolean(),
  nudges: z.boolean(),
  /** Local hour of the nudge; never at night (FR-026). */
  nudgeHour: z.number().int().min(9).max(20),
});
export type HabitPreferences = z.infer<typeof HabitPreferences>;

/** Colours the dog's collar can have; the app holds the actual colours. */
export const COLLARS = ['red', 'yellow', 'green', 'purple', 'blue'] as const;

/** The household's Samoyed (FR-018). Its mood and coat are derived, not stored. */
export const Mascot = z.object({ name: TrimmedText(1, 20).nullable(), collar: z.enum(COLLARS) });
export type Mascot = z.infer<typeof Mascot>;

/** Something to celebrate that the caller has not seen yet (FR-021). `key` marks it as seen. */
export const Celebration = z.discriminatedUnion('type', [
  z.object({ key: z.string(), type: z.literal('month'), monthStart: LocalDate, monthEnd: LocalDate }),
  z.object({ key: z.string(), type: z.literal('streak'), days: z.number().int() }),
  z.object({ key: z.string(), type: z.literal('goal'), goalName: z.string(), percent: z.number().int() }),
]);
export type Celebration = z.infer<typeof Celebration>;

export const SeenCelebrationsRequest = z.object({
  keys: z.array(z.string().regex(/^(month|streak|goal):[0-9a-f:-]{10,60}$/)).min(1).max(50),
});
export type SeenCelebrationsRequest = z.infer<typeof SeenCelebrationsRequest>;

/** The same for every member, except `preferences` and `celebrations`. Never says who did what (FR-001). */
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
  /** The latest day someone checked in; the dog sleeps when it is long ago. */
  lastCheckIn: LocalDate.nullable(),
  mascot: Mascot,
  celebrations: z.array(Celebration),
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
