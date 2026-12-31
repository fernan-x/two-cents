import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  index,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { budgets, memberships } from './budgets';
import { users } from './identity';
import { budgetMonths } from './planning';

// Tables for spec 006 (cooperative gamification). See specs/006-cooperative-gamification/data-model.md.

const ts = (name: string) =>
  timestamp(name, { withTimezone: true, mode: 'date' });

/** "Nothing spent" on a day (FR-009). Holds no member on purpose: nobody is singled out (FR-001). */
export const nothingSpentDays = pgTable(
  'nothing_spent_day',
  {
    budgetId: uuid('budget_id')
      .notNull()
      .references(() => budgets.id, { onDelete: 'cascade' }),
    day: date('day', { mode: 'string' }).notNull(),
    confirmedAt: ts('confirmed_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.budgetId, t.day] })],
);

/** A month closed with the review; it holds its badge while it is Closed (FR-017). */
export const monthReviews = pgTable('month_review', {
  monthId: uuid('month_id')
    .primaryKey()
    .references(() => budgetMonths.id, { onDelete: 'cascade' }),
  completedAt: ts('completed_at').notNull(),
});

/** What a member wants to see and hear (FR-025, FR-026). No row = the defaults. */
export const habitPreferences = pgTable(
  'habit_preference',
  {
    membershipId: uuid('membership_id')
      .primaryKey()
      .references(() => memberships.id, { onDelete: 'cascade' }),
    streak: boolean('streak').notNull().default(true),
    badges: boolean('badges').notNull().default(true),
    nudges: boolean('nudges').notNull().default(false),
    nudgeHour: smallint('nudge_hour').notNull().default(19),
    updatedAt: ts('updated_at').notNull(),
  },
  (t) => [
    check(
      'habit_preference_not_at_night',
      sql`${t.nudgeHour} BETWEEN 9 AND 20`,
    ),
  ],
);

/** One row per person and local day: the key is what makes "at most one a day" certain (FR-026). */
export const nudgeLog = pgTable(
  'nudge_log',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    sentOn: date('sent_on', { mode: 'string' }).notNull(),
    budgetId: uuid('budget_id')
      .notNull()
      .references(() => budgets.id, { onDelete: 'cascade' }),
    kind: text('kind', { enum: ['review', 'check_in'] }).notNull(),
    monthId: uuid('month_id').references(() => budgetMonths.id, {
      onDelete: 'cascade',
    }),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.sentOn] }),
    index('nudge_log_budget_idx').on(t.budgetId),
    check(
      'nudge_log_kind',
      sql`(${t.kind} = 'review' AND ${t.monthId} IS NOT NULL) OR (${t.kind} = 'check_in' AND ${t.monthId} IS NULL)`,
    ),
  ],
);
