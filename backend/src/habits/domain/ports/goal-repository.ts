import type { GoalChangeView } from '@two-cents/shared/contracts';

export interface Goal {
  id: string;
  budgetId: string;
  name: string;
  targetMinor: bigint;
  targetDate: string | null;
  startingMinor: bigint;
  archivedAt: Date | null;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

/** A savings line that can feed a goal: never private. Taken from its latest month. */
export interface LinkableLine {
  seriesId: string;
  label: string;
  /** Null for a shared line. */
  ownerMembershipId: string | null;
}

export interface GoalLink {
  seriesId: string;
  goalId: string;
}

export interface GoalRepository {
  /** Oldest first, archived included. */
  list(budgetId: string): Promise<Goal[]>;
  save(goal: Goal): Promise<void>;
  delete(goalId: string): Promise<void>;
  links(budgetId: string): Promise<GoalLink[]>;
  link(budgetId: string, seriesId: string, goalId: string): Promise<void>;
  unlink(budgetId: string, seriesId: string): Promise<void>;
  linkable(budgetId: string): Promise<LinkableLine[]>;
  /** What was recorded on each goal's linked lines, over every month (FR-031). */
  contributed(budgetId: string): Promise<Map<string, bigint>>;
  record(
    change: GoalChangeView & { budgetId: string; goalId: string },
  ): Promise<void>;
  /** Newest first. */
  history(budgetId: string, limit: number): Promise<GoalChangeView[]>;
}
export const GOAL_REPOSITORY = Symbol('GoalRepository');
