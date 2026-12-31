import { Injectable, type OnModuleInit } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import {
  type BudgetExportContributor,
  BudgetExportContributors,
  type ExportContribution,
} from '../../../budgets/application/services/export-contributors';
import { DrizzleTransactionRunner } from '../../../shared-kernel/infrastructure/db/drizzle-transaction-runner';

/**
 * Principle III: adds the household's "nothing spent" days and reviews, and the user's own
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
        sql`SELECT streak, badges, nudges, nudge_hour, updated_at::text AS updated_at
            FROM habit_preference WHERE membership_id = ${m.membershipId}`,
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
