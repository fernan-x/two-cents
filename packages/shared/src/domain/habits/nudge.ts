import { daysBetween, type LocalDate } from '../budget-month';

/** No nudge between 21:00 and 9:00 (FR-026): the last hour a member can choose is 20. */
export const NUDGE_HOURS = { min: 9, max: 20, default: 19 } as const;
/** A month ready for review is mentioned at most this many times (FR-027). */
export const MAX_REVIEW_NUDGES = 2;
/** After this many check-in nudges without a check-in, they slow to one a week (FR-027). */
export const NUDGES_BEFORE_SLOWING = 3;

/** What decides a member's nudge for one of their budgets. */
export interface NudgeBudget {
  budgetId: string;
  review: { monthId: string; nudgesSent: number } | null;
  checkedInToday: boolean;
  /** The member did not turn the streak off. */
  streakShown: boolean;
  checkInNudgesSinceLastCheckIn: number;
  lastCheckInNudgeOn: LocalDate | null;
}

export type Nudge =
  | { kind: 'review'; budgetId: string; monthId: string }
  | { kind: 'check_in'; budgetId: string };

/** The one nudge a member may get today, over all their budgets, or null (FR-026, FR-027). */
export function chooseNudge(budgets: readonly NudgeBudget[], today: LocalDate): Nudge | null {
  for (const b of budgets)
    if (b.review && b.review.nudgesSent < MAX_REVIEW_NUDGES)
      return { kind: 'review', budgetId: b.budgetId, monthId: b.review.monthId };
  for (const b of budgets) {
    if (b.checkedInToday || !b.streakShown) continue;
    const slowed = b.checkInNudgesSinceLastCheckIn >= NUDGES_BEFORE_SLOWING && b.lastCheckInNudgeOn !== null;
    if (slowed && daysBetween(b.lastCheckInNudgeOn!, today) < 7) continue;
    return { kind: 'check_in', budgetId: b.budgetId };
  }
  return null;
}

/** The hour (0–23) of `instant` in `timeZone`. */
export function localHourIn(instant: Date, timeZone: string): number {
  return Number(new Intl.DateTimeFormat('en-US', { timeZone, hour: '2-digit', hourCycle: 'h23' }).format(instant));
}
