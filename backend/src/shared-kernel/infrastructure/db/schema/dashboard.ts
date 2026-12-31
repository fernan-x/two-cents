import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  pgTable,
  primaryKey,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { memberships } from './budgets';
import { budgetMonths } from './planning';

// Tables for spec 005 (monthly dashboard). See specs/005-monthly-dashboard/data-model.md.

const ts = (name: string) =>
  timestamp(name, { withTimezone: true, mode: 'date' });

/** "Transfer done", ticked by a member for a month (FR-012). No row = not done. */
export const memberTransfers = pgTable(
  'member_transfer',
  {
    monthId: uuid('month_id')
      .notNull()
      .references(() => budgetMonths.id, { onDelete: 'cascade' }),
    membershipId: uuid('membership_id')
      .notNull()
      .references(() => memberships.id, { onDelete: 'cascade' }),
    /** The planned transfer when it was ticked (FR-013). */
    amountMinor: bigint('amount_minor', { mode: 'bigint' }).notNull(),
    markedAt: ts('marked_at').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.monthId, t.membershipId] }),
    check('member_transfer_amount_positive', sql`${t.amountMinor} >= 0`),
  ],
);

/** Opt-in to the recap of closed months (FR-029). No row = off. */
export const recapPreferences = pgTable('recap_preference', {
  membershipId: uuid('membership_id')
    .primaryKey()
    .references(() => memberships.id, { onDelete: 'cascade' }),
  enabled: boolean('enabled').notNull(),
  updatedAt: ts('updated_at').notNull(),
});
