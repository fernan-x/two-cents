import { Injectable, type OnModuleInit } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import {
  type BudgetExportContributor,
  BudgetExportContributors,
  type ExportContribution,
} from '../../../budgets/application/services/export-contributors';
import { DrizzleTransactionRunner } from '../../../shared-kernel/infrastructure/db/drizzle-transaction-runner';

/**
 * Principle III: adds the household's "nothing spent" days, reviews, dog and goals, and the user's own
 * preferences and nudges, to the GDPR export.
 */
@Injectable()
export class HabitsExportContributor
  implements BudgetExportContributor, OnModuleInit
{
  constructor(
    private readonly registry: BudgetExportContributors,
    private readonly db: DrizzleTransactionRunner,
  ) {}

  onModuleInit(): void {
    this.registry.register(this);
  }

  async contribute(
    memberships: Parameters<BudgetExportContributor['contribute']>[0],
  ): Promise<ExportContribution> {
    const out: ExportContribution = {
      sections: {
        nothing_spent_days: [],
        month_reviews: [],
        habit_preferences: [],
        nudges: [],
        mascot: [],
        savings_goals: [],
        savings_goal_history: [],
      },
      files: [],
    };
    const exec = this.db.executor();
    for (const m of memberships) {
      const add = async (
        section: string,
        query: ReturnType<typeof sql>,
      ): Promise<void> => {
        const { rows } =
          await exec.execute<Record<string, string | number | boolean>>(query);
        for (const r of rows)
          out.sections[section].push({ budgetName: m.budgetName, ...r });
      };
      await add(
        'nothing_spent_days',
        sql`SELECT day::text AS day, confirmed_at::text AS confirmed_at
            FROM nothing_spent_day WHERE budget_id = ${m.budgetId} ORDER BY day`,
      );
      await add(
        'month_reviews',
        sql`SELECT bm.period_start::text AS month, r.completed_at::text AS completed_at
            FROM month_review r JOIN budget_month bm ON bm.id = r.month_id
            WHERE bm.budget_id = ${m.budgetId} ORDER BY bm.period_start`,
      );
      await add(
        'habit_preferences',
        sql`SELECT mascot, streak, badges, nudges, nudge_hour, updated_at::text AS updated_at
            FROM habit_preference WHERE membership_id = ${m.membershipId}`,
      );
      await add(
        'mascot',
        sql`SELECT coalesce(name, '') AS name, collar FROM mascot WHERE budget_id = ${m.budgetId}`,
      );
      await add(
        'savings_goals',
        sql`SELECT name, target_minor::text AS target_minor, coalesce(target_date::text, '') AS target_date,
              starting_minor::text AS starting_minor, (archived_at IS NOT NULL) AS archived
            FROM savings_goal WHERE budget_id = ${m.budgetId} ORDER BY created_at`,
      );
      await add(
        'savings_goal_history',
        sql`SELECT goal_name, action, changes::text AS changes, created_at::text AS created_at,
              (actor_membership_id = ${m.membershipId}) IS TRUE AS by_me
            FROM goal_change WHERE budget_id = ${m.budgetId} ORDER BY created_at`,
      );
      await add(
        'nudges',
        sql`SELECT n.sent_on::text AS sent_on, n.kind FROM nudge_log n
            JOIN membership me ON me.id = ${m.membershipId} AND me.user_id = n.user_id
            WHERE n.budget_id = ${m.budgetId} ORDER BY n.sent_on`,
      );
    }
    return out;
  }
}
