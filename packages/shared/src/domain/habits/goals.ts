/** Milestones of a savings goal, in percent (FR-032). */
export const GOAL_MILESTONES = [25, 50, 75, 100] as const;

export interface GoalFigures {
  saved: bigint;
  /** Rounded down, so 100 % is never shown early; not below 0. */
  permille: number;
  /** The highest milestone reached; 0 = none. */
  milestone: number;
}

/** Where a goal stands: its starting amount plus the actuals of its linked lines (FR-031). */
export function goalFigures(goal: { target: bigint; starting: bigint; contributed: bigint }): GoalFigures {
  const saved = goal.starting + goal.contributed;
  const permille = saved > 0n ? Number((saved * 1000n) / goal.target) : 0;
  return { saved, permille, milestone: GOAL_MILESTONES.filter((m) => permille >= m * 10).at(-1) ?? 0 };
}

/** The milestone to celebrate with one member, or null. Only the highest one, and never twice (FR-032). */
export function goalCelebration(input: {
  milestone: number;
  /** The milestone the starting amount alone had reached. */
  startedAt: number;
  seen: readonly number[];
}): number | null {
  return input.milestone > Math.max(input.startedAt, 0, ...input.seen) ? input.milestone : null;
}
