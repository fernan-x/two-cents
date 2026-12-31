import type { HabitPreferences, Mascot } from '@two-cents/shared/contracts';

/** What is needed to know the day of an entry (research R2). */
export interface Entry {
  id: string;
  createdAt: Date;
  origin: string;
}

export interface ReviewMonth {
  id: string;
  periodStart: string;
  periodEnd: string;
}

export interface HabitsRepository {
  /** Entries before this do not count (FR-039); null = no limit. */
  habitsSince(budgetId: string): Promise<Date | null>;
  /** Every transaction of the budget a person recorded. */
  entries(budgetId: string): Promise<Entry[]>;
  /** Entries deleted since `since`, from the change history (FR-010). */
  deletedEntries(budgetId: string, since: Date): Promise<Entry[]>;
  confirmedDays(budgetId: string): Promise<string[]>;
  confirmDay(budgetId: string, day: string, now: Date): Promise<void>;
  /** Active months, oldest first. */
  activeMonths(budgetId: string): Promise<ReviewMonth[]>;
  /** Starts of the Closed months that were reviewed, newest first. */
  reviewedMonths(budgetId: string): Promise<string[]>;
  /** Months closed since `since`, newest first; imported ones apart. */
  closedSince(budgetId: string, since: Date): Promise<ReviewMonth[]>;
  mascot(budgetId: string): Promise<Mascot>;
  saveMascot(budgetId: string, mascot: Mascot, now: Date): Promise<void>;
  /** Keys of the celebrations a member already saw. */
  seen(membershipId: string): Promise<Set<string>>;
  markSeen(
    membershipId: string,
    keys: readonly string[],
    now: Date,
  ): Promise<void>;
  /** Keeps the first completion. */
  saveReview(monthId: string, now: Date): Promise<void>;
  preferences(membershipId: string): Promise<HabitPreferences>;
  savePreferences(
    membershipId: string,
    preferences: HabitPreferences,
    now: Date,
  ): Promise<void>;
}
export const HABITS_REPOSITORY = Symbol('HabitsRepository');

/** A member who accepted nudges for a budget where they can act. */
export interface NudgeCandidate {
  userId: string;
  budgetId: string;
  hour: number;
  streak: boolean;
  /** Null when unnamed, or when the member turned the mascot off. */
  mascotName: string | null;
  /** Of their latest signed-in device, else of the budget. */
  timeZone: string;
}

export interface SentNudge {
  sentOn: string;
  budgetId: string;
  kind: 'review' | 'check_in';
  monthId: string | null;
}

export interface NudgeRepository {
  candidates(): Promise<NudgeCandidate[]>;
  /** Nudges already sent to a person, newest first. */
  sentTo(userId: string): Promise<SentNudge[]>;
  /** When a month recap (spec 005) was last sent to the person. */
  lastRecapAt(userId: string): Promise<Date | null>;
  /** False when the person already has a nudge for that day: then nothing may be sent. */
  claim(userId: string, nudge: SentNudge): Promise<boolean>;
}
export const NUDGE_REPOSITORY = Symbol('NudgeRepository');
