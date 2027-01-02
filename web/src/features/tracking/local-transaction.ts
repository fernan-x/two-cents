import type { MonthTransactionsView, TransactionView } from '@two-cents/shared/contracts';

/** A transaction shown before the server confirmed it (spec 004 FR-010, research R3). */
export type LocalTransaction = TransactionView & { _pending?: true };

export type ListData = Omit<MonthTransactionsView, 'transactions'> & {
  transactions: LocalTransaction[];
  /** Some changes are not on the server yet: totals must be recomputed here. Also true for a deletion, which leaves no row. */
  waiting?: boolean;
};
