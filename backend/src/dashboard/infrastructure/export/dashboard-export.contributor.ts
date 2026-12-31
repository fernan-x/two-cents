import { Injectable, type OnModuleInit } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import {
  type BudgetExportContributor,
  BudgetExportContributors,
  type ExportContribution,
} from '../../../budgets/application/services/export-contributors';
import { DrizzleTransactionRunner } from '../../../shared-kernel/infrastructure/db/drizzle-transaction-runner';

/**
 * Principle III: adds transfer marks (visible to the whole budget) and the user's own recap
 * preference to the GDPR export.
 */
@Injectable()
export class DashboardExportContributor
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
      sections: { transfers: [], recap_preferences: [] },
      files: [],
    };
    const exec = this.db.executor();
    for (const m of memberships) {
      const transfers = await exec.execute<Record<string, string>>(sql`
        SELECT bm.period_start::text AS month, mt.membership_id::text AS member,
               mt.amount_minor::text AS amount_minor, mt.marked_at::text AS marked_at
        FROM member_transfer mt JOIN budget_month bm ON bm.id = mt.month_id
        WHERE bm.budget_id = ${m.budgetId} ORDER BY bm.period_start, mt.marked_at`);
      for (const r of transfers.rows)
        out.sections.transfers.push({ budgetName: m.budgetName, ...r });
      const recap = await exec.execute<Record<string, string | boolean>>(sql`
        SELECT enabled, updated_at::text AS updated_at
        FROM recap_preference WHERE membership_id = ${m.membershipId}`);
      for (const r of recap.rows)
        out.sections.recap_preferences.push({
          budgetName: m.budgetName,
          ...r,
        });
    }
    return out;
  }
}
