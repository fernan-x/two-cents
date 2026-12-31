import { Injectable } from '@nestjs/common';
import type { HabitPreferences, Mascot } from '@two-cents/shared/contracts';
import { NUDGE_HOURS } from '@two-cents/shared/domain';
import { and, asc, desc, eq, gte, ne, sql } from 'drizzle-orm';
import { DrizzleTransactionRunner } from '../../../shared-kernel/infrastructure/db/drizzle-transaction-runner';
import {
  budgetMonths,
  budgets,
  celebrationsSeen,
  habitPreferences,
  mascots,
  monthReviews,
  nothingSpentDays,
  nudgeLog,
  txns,
} from '../../../shared-kernel/infrastructure/db/schema';
import type {
  Entry,
  HabitsRepository,
  NudgeCandidate,
  NudgeRepository,
  ReviewMonth,
  SentNudge,
} from '../../domain/ports/repositories';

const DEFAULTS: HabitPreferences = {
  mascot: true,
  streak: true,
  badges: true,
  nudges: false,
  nudgeHour: NUDGE_HOURS.default,
};

@Injectable()
export class DrizzleHabitsRepository implements HabitsRepository {
  constructor(private readonly db: DrizzleTransactionRunner) {}

  async habitsSince(budgetId: string): Promise<Date | null> {
    const [row] = await this.db
      .executor()
      .select({ since: budgets.habitsSince })
      .from(budgets)
      .where(eq(budgets.id, budgetId));
    return row?.since ?? null;
  }

  entries(budgetId: string): Promise<Entry[]> {
    return this.db
      .executor()
      .select({ id: txns.id, createdAt: txns.createdAt, origin: txns.origin })
      .from(txns)
      .where(and(eq(txns.budgetId, budgetId), ne(txns.origin, 'recurring')));
  }

  async deletedEntries(budgetId: string, since: Date): Promise<Entry[]> {
    // The `created` record tells when the server received the entry and whether a person made it.
    const { rows } = await this.db.executor().execute<{
      id: string;
      created_at: string;
      cause: string;
    }>(sql`
      SELECT d.id, c.created_at::text AS created_at, c.cause::text AS cause
      FROM (
        SELECT DISTINCT x.entity_id AS id FROM month_change x
        JOIN budget_month m ON m.id = x.month_id AND m.budget_id = ${budgetId}
        WHERE x.entity = 'transaction' AND x.action = 'deleted' AND x.created_at >= ${since.toISOString()}::timestamptz
      ) d
      CROSS JOIN LATERAL (
        SELECT y.created_at, y.cause FROM month_change y
        WHERE y.entity_id = d.id AND y.entity = 'transaction' AND y.action = 'created'
        ORDER BY y.created_at LIMIT 1
      ) c`);
    return rows.map((r) => ({
      id: r.id,
      createdAt: new Date(r.created_at),
      origin: r.cause,
    }));
  }

  async confirmedDays(budgetId: string): Promise<string[]> {
    const rows = await this.db
      .executor()
      .select({ day: nothingSpentDays.day })
      .from(nothingSpentDays)
      .where(eq(nothingSpentDays.budgetId, budgetId));
    return rows.map((r) => r.day);
  }

  async confirmDay(budgetId: string, day: string, now: Date): Promise<void> {
    await this.db
      .executor()
      .insert(nothingSpentDays)
      .values({ budgetId, day, confirmedAt: now })
      .onConflictDoNothing();
  }

  activeMonths(budgetId: string): Promise<ReviewMonth[]> {
    return this.db
      .executor()
      .select({
        id: budgetMonths.id,
        periodStart: budgetMonths.periodStart,
        periodEnd: budgetMonths.periodEnd,
      })
      .from(budgetMonths)
      .where(
        and(
          eq(budgetMonths.budgetId, budgetId),
          eq(budgetMonths.status, 'active'),
        ),
      )
      .orderBy(asc(budgetMonths.periodStart));
  }

  async reviewedMonths(budgetId: string): Promise<string[]> {
    const rows = await this.db
      .executor()
      .select({ start: budgetMonths.periodStart })
      .from(monthReviews)
      .innerJoin(budgetMonths, eq(budgetMonths.id, monthReviews.monthId))
      .where(
        and(
          eq(budgetMonths.budgetId, budgetId),
          eq(budgetMonths.status, 'closed'),
        ),
      )
      .orderBy(desc(budgetMonths.periodStart));
    return rows.map((r) => r.start);
  }

  async saveReview(monthId: string, now: Date): Promise<void> {
    await this.db
      .executor()
      .insert(monthReviews)
      .values({ monthId, completedAt: now })
      .onConflictDoNothing();
  }

  async mascot(budgetId: string): Promise<Mascot> {
    const [row] = await this.db
      .executor()
      .select({ name: mascots.name, collar: mascots.collar })
      .from(mascots)
      .where(eq(mascots.budgetId, budgetId));
    return row
      ? { name: row.name, collar: row.collar as Mascot['collar'] }
      : { name: null, collar: 'red' };
  }

  async saveMascot(budgetId: string, mascot: Mascot, now: Date): Promise<void> {
    const values = { ...mascot, updatedAt: now };
    await this.db
      .executor()
      .insert(mascots)
      .values({ budgetId, ...values })
      .onConflictDoUpdate({ target: mascots.budgetId, set: values });
  }

  async seen(membershipId: string): Promise<Set<string>> {
    const rows = await this.db
      .executor()
      .select({ key: celebrationsSeen.key })
      .from(celebrationsSeen)
      .where(eq(celebrationsSeen.membershipId, membershipId));
    return new Set(rows.map((r) => r.key));
  }

  async markSeen(
    membershipId: string,
    keys: readonly string[],
    now: Date,
  ): Promise<void> {
    await this.db
      .executor()
      .insert(celebrationsSeen)
      .values(keys.map((key) => ({ membershipId, key, seenAt: now })))
      .onConflictDoNothing();
  }

  closedSince(budgetId: string, since: Date): Promise<ReviewMonth[]> {
    return this.db
      .executor()
      .select({
        id: budgetMonths.id,
        periodStart: budgetMonths.periodStart,
        periodEnd: budgetMonths.periodEnd,
      })
      .from(budgetMonths)
      .where(
        and(
          eq(budgetMonths.budgetId, budgetId),
          eq(budgetMonths.status, 'closed'),
          ne(budgetMonths.createdFrom, 'import'),
          gte(budgetMonths.closedAt, since),
        ),
      )
      .orderBy(desc(budgetMonths.periodStart));
  }

  async preferences(membershipId: string): Promise<HabitPreferences> {
    const [row] = await this.db
      .executor()
      .select({
        mascot: habitPreferences.mascot,
        streak: habitPreferences.streak,
        badges: habitPreferences.badges,
        nudges: habitPreferences.nudges,
        nudgeHour: habitPreferences.nudgeHour,
      })
      .from(habitPreferences)
      .where(eq(habitPreferences.membershipId, membershipId));
    return row ?? DEFAULTS;
  }

  async savePreferences(
    membershipId: string,
    preferences: HabitPreferences,
    now: Date,
  ): Promise<void> {
    const values = { ...preferences, updatedAt: now };
    await this.db
      .executor()
      .insert(habitPreferences)
      .values({ membershipId, ...values })
      .onConflictDoUpdate({
        target: habitPreferences.membershipId,
        set: values,
      });
  }
}

@Injectable()
export class DrizzleNudgeRepository implements NudgeRepository {
  constructor(private readonly db: DrizzleTransactionRunner) {}

  async candidates(): Promise<NudgeCandidate[]> {
    // Viewers cannot record or close anything: a nudge would ask them for nothing.
    const { rows } = await this.db.executor().execute<{
      user_id: string;
      budget_id: string;
      hour: number;
      streak: boolean;
      mascot: string | null;
      time_zone: string;
    }>(sql`
      SELECT m.user_id, m.budget_id, p.nudge_hour AS hour, p.streak,
             CASE WHEN p.mascot THEN pet.name END AS mascot,
             coalesce(d.time_zone, b.time_zone) AS time_zone
      FROM habit_preference p
      JOIN membership m ON m.id = p.membership_id AND m.left_at IS NULL AND m.role <> 'viewer'
      JOIN budget b ON b.id = m.budget_id AND b.deleted_at IS NULL
      JOIN LATERAL (
        SELECT pd.time_zone FROM push_device pd
        JOIN sessions s ON s.id = pd.session_id AND s.revoked_at IS NULL
        WHERE pd.user_id = m.user_id ORDER BY pd.updated_at DESC LIMIT 1
      ) d ON true
      LEFT JOIN mascot pet ON pet.budget_id = m.budget_id
      WHERE p.nudges
      ORDER BY m.user_id, m.joined_at, m.id`);
    return rows.map((r) => ({
      userId: r.user_id,
      budgetId: r.budget_id,
      hour: r.hour,
      streak: r.streak,
      mascotName: r.mascot,
      timeZone: r.time_zone,
    }));
  }

  sentTo(userId: string): Promise<SentNudge[]> {
    return this.db
      .executor()
      .select({
        sentOn: nudgeLog.sentOn,
        budgetId: nudgeLog.budgetId,
        kind: nudgeLog.kind,
        monthId: nudgeLog.monthId,
      })
      .from(nudgeLog)
      .where(eq(nudgeLog.userId, userId))
      .orderBy(desc(nudgeLog.sentOn));
  }

  async lastRecapAt(userId: string): Promise<Date | null> {
    const { rows } = await this.db.executor().execute<{
      at: string | null;
    }>(sql`
      SELECT max(bm.recap_queued_at)::text AS at FROM budget_month bm
      JOIN membership m ON m.budget_id = bm.budget_id AND m.user_id = ${userId} AND m.left_at IS NULL
      JOIN recap_preference r ON r.membership_id = m.id AND r.enabled
      WHERE bm.created_from <> 'import'`);
    return rows[0]?.at ? new Date(rows[0].at) : null;
  }

  async claim(userId: string, nudge: SentNudge): Promise<boolean> {
    const rows = await this.db
      .executor()
      .insert(nudgeLog)
      .values({ userId, ...nudge })
      .onConflictDoNothing()
      .returning({ sentOn: nudgeLog.sentOn });
    return rows.length > 0;
  }
}
