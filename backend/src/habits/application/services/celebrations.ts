import { Inject, Injectable } from '@nestjs/common';
import type { Celebration } from '@two-cents/shared/contracts';
import { goalCelebration, goalFigures } from '@two-cents/shared/domain';
import type { BudgetAccessGrant } from '../../../budgets/application/services/budget-access';
import { GetDashboard } from '../../../dashboard/application/use-cases/get-dashboard';
import {
  GOAL_REPOSITORY,
  type GoalRepository,
} from '../../domain/ports/goal-repository';
import {
  HABITS_REPOSITORY,
  type HabitsRepository,
} from '../../domain/ports/repositories';
import type { HabitsState } from './habits-state';

/** An older closing is no longer news. */
const MONTH_NEWS_MS = 7 * 86_400_000;

/**
 * What a member has not seen celebrated yet (FR-021). Worked out from what exists now, so a deletion
 * withdraws it silently (FR-004); only "seen" is stored, so it never comes back twice.
 */
@Injectable()
export class Celebrations {
  constructor(
    private readonly dashboard: GetDashboard,
    @Inject(HABITS_REPOSITORY) private readonly habits: HabitsRepository,
    @Inject(GOAL_REPOSITORY) private readonly goals: GoalRepository,
  ) {}

  async unseen(
    { budget, membership }: BudgetAccessGrant,
    state: HabitsState,
    now: Date,
  ): Promise<Celebration[]> {
    const seen = await this.habits.seen(membership.id);
    const out: Celebration[] = [];

    const since = Math.max(
      now.getTime() - MONTH_NEWS_MS,
      membership.joinedAt.getTime(),
      state.since?.getTime() ?? 0,
    );
    for (const m of await this.habits.closedSince(budget.id, new Date(since))) {
      const key = `month:${m.id}`;
      // Figures are only computed for a month not celebrated yet.
      if (seen.has(key)) continue;
      const view = await this.dashboard.execute(
        { userId: membership.userId! },
        budget.id,
        m.periodStart,
      );
      if (
        view.state === 'ready' &&
        view.planInvite === null &&
        BigInt(view.household.leftOverMinor) >= 0n
      )
        out.push({
          key,
          type: 'month',
          monthStart: m.periodStart,
          monthEnd: m.periodEnd,
        });
    }

    const recordKey = `streak:${state.record}`;
    if (state.record && !seen.has(recordKey))
      out.push({ key: recordKey, type: 'streak', days: state.streak.current });

    const contributed = await this.goals.contributed(budget.id);
    for (const g of await this.goals.list(budget.id)) {
      if (g.archivedAt) continue;
      const starting = { target: g.targetMinor, starting: g.startingMinor };
      const percent = goalCelebration({
        milestone: goalFigures({
          ...starting,
          contributed: contributed.get(g.id) ?? 0n,
        }).milestone,
        startedAt: goalFigures({ ...starting, contributed: 0n }).milestone,
        seen: [25, 50, 75, 100].filter((p) => seen.has(`goal:${g.id}:${p}`)),
      });
      if (percent !== null)
        out.push({
          key: `goal:${g.id}:${percent}`,
          type: 'goal',
          goalName: g.name,
          percent,
        });
    }
    return out;
  }
}
