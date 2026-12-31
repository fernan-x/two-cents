import { Injectable } from '@nestjs/common';
import { and, eq, isNotNull, isNull, sql } from 'drizzle-orm';
import { DrizzleTransactionRunner } from '../../../shared-kernel/infrastructure/db/drizzle-transaction-runner';
import {
  memberships,
  memberTransfers,
  recapPreferences,
} from '../../../shared-kernel/infrastructure/db/schema';
import type {
  DashboardStateReader,
  MonthState,
  RecapPreferenceRepository,
  TransferMarkRecord,
  TransferMarkRepository,
} from '../../domain/ports/repositories';

@Injectable()
export class DrizzleTransferMarkRepository implements TransferMarkRepository {
  constructor(private readonly db: DrizzleTransactionRunner) {}

  listForMonth(monthId: string): Promise<TransferMarkRecord[]> {
    return this.db
      .executor()
      .select()
      .from(memberTransfers)
      .where(eq(memberTransfers.monthId, monthId));
  }

  async save(mark: TransferMarkRecord): Promise<void> {
    await this.db
      .executor()
      .insert(memberTransfers)
      .values(mark)
      .onConflictDoUpdate({
        target: [memberTransfers.monthId, memberTransfers.membershipId],
        set: { amountMinor: mark.amountMinor, markedAt: mark.markedAt },
      });
  }

  async delete(monthId: string, membershipId: string): Promise<void> {
    await this.db
      .executor()
      .delete(memberTransfers)
      .where(
        and(
          eq(memberTransfers.monthId, monthId),
          eq(memberTransfers.membershipId, membershipId),
        ),
      );
  }
}

@Injectable()
export class DrizzleRecapPreferenceRepository implements RecapPreferenceRepository {
  constructor(private readonly db: DrizzleTransactionRunner) {}

  async isEnabled(membershipId: string): Promise<boolean> {
    const [row] = await this.db
      .executor()
      .select({ enabled: recapPreferences.enabled })
      .from(recapPreferences)
      .where(eq(recapPreferences.membershipId, membershipId));
    return row?.enabled ?? false;
  }

  async set(membershipId: string, enabled: boolean, now: Date): Promise<void> {
    await this.db
      .executor()
      .insert(recapPreferences)
      .values({ membershipId, enabled, updatedAt: now })
      .onConflictDoUpdate({
        target: recapPreferences.membershipId,
        set: { enabled, updatedAt: now },
      });
  }

  async recipients(budgetId: string): Promise<string[]> {
    const rows = await this.db
      .executor()
      .select({ userId: memberships.userId })
      .from(recapPreferences)
      .innerJoin(memberships, eq(memberships.id, recapPreferences.membershipId))
      .where(
        and(
          eq(memberships.budgetId, budgetId),
          eq(recapPreferences.enabled, true),
          isNull(memberships.leftAt),
          isNotNull(memberships.userId),
        ),
      );
    return rows.map((r) => r.userId!);
  }
}

@Injectable()
export class DrizzleDashboardStateReader implements DashboardStateReader {
  constructor(private readonly db: DrizzleTransactionRunner) {}

  async month(budgetId: string, periodStart: string): Promise<MonthState> {
    const { rows } = await this.db.executor().execute<{
      revision: string | null;
      previous_revision: string | null;
      rules_count: string;
      rules_latest: string | null;
      copy_from: string | null;
    }>(sql`
      SELECT
        (SELECT revision::text FROM budget_month
          WHERE budget_id = ${budgetId} AND period_start = ${periodStart}::date) AS revision,
        (SELECT revision::text FROM budget_month
          WHERE budget_id = ${budgetId} AND period_end = ${periodStart}::date - 1) AS previous_revision,
        (SELECT count(*)::text FROM recurring_txn_rule WHERE budget_id = ${budgetId}) AS rules_count,
        (SELECT max(updated_at)::text FROM recurring_txn_rule WHERE budget_id = ${budgetId}) AS rules_latest,
        (SELECT max(bm.period_start)::text FROM budget_month bm
          WHERE bm.budget_id = ${budgetId} AND bm.period_start < ${periodStart}::date
            AND EXISTS (SELECT 1 FROM budget_line bl WHERE bl.month_id = bm.id)) AS copy_from`);
    const r = rows[0];
    return {
      revision: r.revision,
      previousRevision: r.previous_revision,
      rulesCount: Number(r.rules_count),
      rulesLatest: r.rules_latest,
      copyFrom: r.copy_from,
    };
  }
}
