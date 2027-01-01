import { Inject, Injectable } from '@nestjs/common';
import {
  checkInDay,
  computeStreak,
  isReviewable,
  type LocalDate,
  type Streak,
  streakRecord,
} from '@two-cents/shared/domain';
import type { Budget } from '../../../budgets/domain/entities/budget';
import {
  HABITS_REPOSITORY,
  type HabitsRepository,
  type ReviewMonth,
} from '../../domain/ports/repositories';

/** How long a day emptied by a deletion can still be confirmed as "nothing spent". */
const CORRECTABLE_FOR_MS = 7 * 86_400_000;

export interface HabitsState {
  today: LocalDate;
  /** Every day someone checked in. */
  days: Set<LocalDate>;
  streak: Streak;
  /** First day of the running streak when it is a new record (FR-021). */
  record: LocalDate | null;
  lastCheckIn: LocalDate | null;
  /** Nothing before this day counts for this household; null = no limit. */
  since: Date | null;
  /** Past days left without an entry by a recent deletion, latest first (FR-010). */
  correctable: LocalDate[];
  /** The oldest month ready for its review (FR-012). */
  review: ReviewMonth | null;
}

/**
 * The household's habits, worked out from what exists now (research R1): nothing here is stored, so
 * creating and deleting transactions leaves no trace (FR-004).
 */
@Injectable()
export class HabitsStates {
  constructor(
    @Inject(HABITS_REPOSITORY) private readonly habits: HabitsRepository,
  ) {}

  async of(budget: Budget, now: Date): Promise<HabitsState> {
    // One after the other: writers call this inside their transaction, which has one connection.
    const since = await this.habits.habitsSince(budget.id);
    const entries = await this.habits.entries(budget.id);
    const deleted = await this.habits.deletedEntries(
      budget.id,
      new Date(now.getTime() - CORRECTABLE_FOR_MS),
    );
    const confirmed = await this.habits.confirmedDays(budget.id);
    const months = await this.habits.activeMonths(budget.id);
    const today = budget.today(now);
    const first = since ? budget.today(since) : '';
    const dayOf = (e: (typeof entries)[number]) =>
      checkInDay(e, budget.timeZone);
    const counts = (d: LocalDate | null): d is LocalDate =>
      d !== null && d >= first;

    const days = new Set([...entries.map(dayOf), ...confirmed].filter(counts));
    const correctable = [...new Set(deleted.map(dayOf).filter(counts))]
      .filter((d) => d < today && !days.has(d))
      .sort()
      .reverse();
    return {
      today,
      days,
      streak: computeStreak(days, today),
      record: streakRecord(days, today),
      lastCheckIn:
        [...days]
          .filter((d) => d <= today)
          .sort()
          .pop() ?? null,
      since,
      correctable,
      review:
        months.find((m) =>
          isReviewable({ status: 'active', periodEnd: m.periodEnd }, today),
        ) ?? null,
    };
  }
}
