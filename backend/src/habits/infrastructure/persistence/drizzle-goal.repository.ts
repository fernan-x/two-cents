import { Injectable } from '@nestjs/common';
import type { GoalChangeView } from '@two-cents/shared/contracts';
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { DrizzleTransactionRunner } from '../../../shared-kernel/infrastructure/db/drizzle-transaction-runner';
import {
  goalChanges,
  goalLines,
  savingsGoals,
} from '../../../shared-kernel/infrastructure/db/schema';
import type {
  Goal,
  GoalLink,
  GoalRepository,
  LinkableLine,
} from '../../domain/ports/goal-repository';

@Injectable()
export class DrizzleGoalRepository implements GoalRepository {
  constructor(private readonly db: DrizzleTransactionRunner) {}

  list(budgetId: string): Promise<Goal[]> {
    return this.db
      .executor()
      .select()
      .from(savingsGoals)
      .where(eq(savingsGoals.budgetId, budgetId))
      .orderBy(asc(savingsGoals.createdAt), asc(savingsGoals.id));
  }

  async save(goal: Goal): Promise<void> {
    await this.db
      .executor()
      .insert(savingsGoals)
      .values(goal)
      .onConflictDoUpdate({ target: savingsGoals.id, set: goal });
  }

  async delete(goalId: string): Promise<void> {
    await this.db
      .executor()
      .delete(savingsGoals)
      .where(eq(savingsGoals.id, goalId));
  }

  links(budgetId: string): Promise<GoalLink[]> {
    return this.db
      .executor()
      .select({ seriesId: goalLines.seriesId, goalId: goalLines.goalId })
      .from(goalLines)
      .where(eq(goalLines.budgetId, budgetId));
  }

  async link(
    budgetId: string,
    seriesId: string,
    goalId: string,
  ): Promise<void> {
    await this.db
      .executor()
      .insert(goalLines)
      .values({ budgetId, seriesId, goalId });
  }

  async unlink(budgetId: string, seriesId: string): Promise<void> {
    await this.db
      .executor()
      .delete(goalLines)
      .where(
        and(eq(goalLines.budgetId, budgetId), eq(goalLines.seriesId, seriesId)),
      );
  }

  async linkable(budgetId: string): Promise<LinkableLine[]> {
    // The latest version of each line decides: a line made private since is no longer offered.
    const { rows } = await this.db.executor().execute<{
      series_id: string;
      label: string;
      owner: string | null;
    }>(sql`
      SELECT series_id, label, owner FROM (
        SELECT DISTINCT ON (l.series_id) l.series_id, l.label, l.owner_membership_id AS owner, l.kind, l.is_private
        FROM budget_line l JOIN budget_month m ON m.id = l.month_id
        WHERE l.budget_id = ${budgetId}
        ORDER BY l.series_id, m.period_start DESC
      ) latest
      WHERE kind = 'savings' AND NOT is_private
      ORDER BY label, series_id`);
    return rows.map((r) => ({
      seriesId: r.series_id,
      label: r.label,
      ownerMembershipId: r.owner,
    }));
  }

  async contributed(budgetId: string): Promise<Map<string, bigint>> {
    // Private months of a line never count: the jar would reveal them (FR-048).
    const { rows } = await this.db.executor().execute<{
      goal_id: string;
      total: string;
    }>(sql`
      SELECT g.goal_id, sum(p.amount_minor)::text AS total
      FROM goal_line g
      JOIN budget_line l ON l.budget_id = g.budget_id AND l.series_id = g.series_id
        AND l.kind = 'savings' AND NOT l.is_private
      JOIN txn_part p ON p.line_id = l.id
      WHERE g.budget_id = ${budgetId}
      GROUP BY g.goal_id`);
    return new Map(rows.map((r) => [r.goal_id, BigInt(r.total)]));
  }

  async record(
    change: GoalChangeView & { budgetId: string; goalId: string },
  ): Promise<void> {
    await this.db
      .executor()
      .insert(goalChanges)
      .values({ ...change, createdAt: new Date(change.createdAt) });
  }

  async history(budgetId: string, limit: number): Promise<GoalChangeView[]> {
    const rows = await this.db
      .executor()
      .select()
      .from(goalChanges)
      .where(eq(goalChanges.budgetId, budgetId))
      .orderBy(desc(goalChanges.createdAt), desc(goalChanges.id))
      .limit(limit);
    return rows.map((r) => ({
      id: r.id,
      goalName: r.goalName,
      actorMembershipId: r.actorMembershipId,
      action: r.action,
      changes: r.changes,
      createdAt: r.createdAt.toISOString(),
    }));
  }
}
