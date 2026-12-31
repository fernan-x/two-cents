import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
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
    mascot: boolean('mascot').notNull().default(true),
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

/** The household's Samoyed (FR-018). No row = unnamed, with the default collar. */
export const mascots = pgTable('mascot', {
  budgetId: uuid('budget_id')
    .primaryKey()
    .references(() => budgets.id, { onDelete: 'cascade' }),
  name: text('name'),
  collar: text('collar').notNull(),
  updatedAt: ts('updated_at').notNull(),
});

/** What a member has already seen celebrated (FR-021): each one shows once, on any device. */
export const celebrationsSeen = pgTable(
  'celebration_seen',
  {
    membershipId: uuid('membership_id')
      .notNull()
      .references(() => memberships.id, { onDelete: 'cascade' }),
    key: text('key').notNull(),
    seenAt: ts('seen_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.membershipId, t.key] })],
);

/** A shared savings goal (FR-029). What is saved is never stored: it follows the linked lines (FR-031). */
export const savingsGoals = pgTable(
  'savings_goal',
  {
    id: uuid('id').primaryKey(),
    budgetId: uuid('budget_id')
      .notNull()
      .references(() => budgets.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    targetMinor: bigint('target_minor', { mode: 'bigint' }).notNull(),
    targetDate: date('target_date', { mode: 'string' }),
    startingMinor: bigint('starting_minor', { mode: 'bigint' }).notNull(),
    archivedAt: ts('archived_at'),
    version: integer('version').notNull().default(1),
    createdAt: ts('created_at').notNull(),
    updatedAt: ts('updated_at').notNull(),
  },
  (t) => [
    index('savings_goal_budget_idx').on(t.budgetId),
    check('savings_goal_target', sql`${t.targetMinor} > 0`),
    check('savings_goal_starting', sql`${t.startingMinor} >= 0`),
  ],
);

/**
 * A savings line feeding a goal. It is linked by series, which a recurring line keeps from month to
 * month (FR-030); the key allows one goal at most per line.
 */
export const goalLines = pgTable(
  'goal_line',
  {
    budgetId: uuid('budget_id')
      .notNull()
      .references(() => budgets.id, { onDelete: 'cascade' }),
    seriesId: uuid('series_id').notNull(),
    goalId: uuid('goal_id')
      .notNull()
      .references(() => savingsGoals.id, { onDelete: 'cascade' }),
  },
  (t) => [
    primaryKey({ columns: [t.budgetId, t.seriesId] }),
    index('goal_line_goal_idx').on(t.goalId),
  ],
);

/** History of goals (FR-029); kept when the goal is deleted, so `goalId` has no foreign key. */
export const goalChanges = pgTable(
  'goal_change',
  {
    id: uuid('id').primaryKey(),
    budgetId: uuid('budget_id')
      .notNull()
      .references(() => budgets.id, { onDelete: 'cascade' }),
    goalId: uuid('goal_id').notNull(),
    goalName: text('goal_name').notNull(),
    actorMembershipId: uuid('actor_membership_id').references(
      () => memberships.id,
      { onDelete: 'set null' },
    ),
    action: text('action', {
      enum: ['created', 'updated', 'deleted'],
    }).notNull(),
    changes: jsonb('changes')
      .$type<Array<{ field: string; old: string | null; new: string | null }>>()
      .notNull(),
    createdAt: ts('created_at').notNull(),
  },
  (t) => [index('goal_change_budget_idx').on(t.budgetId, t.createdAt)],
);
