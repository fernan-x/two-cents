/** Bump when a saved shape changes: older saved data is then ignored (spec 005 research R6). */
const SHAPE = 2;

/** TanStack Query keys for spec 006, per budget. All are saved with the offline cache. */
export const habitsKeys = {
  all: (budgetId: string) => ['budgets', budgetId, 'habits'] as const,
  view: (budgetId: string) => ['budgets', budgetId, 'habits', SHAPE, 'view'] as const,
  goals: (budgetId: string) => ['budgets', budgetId, 'habits', SHAPE, 'goals'] as const,
  goalHistory: (budgetId: string) => ['budgets', budgetId, 'habits', SHAPE, 'goalHistory'] as const,
  /** The month after the one under review, or its absence. */
  next: (budgetId: string, monthStart: string) => ['budgets', budgetId, 'habits', SHAPE, 'next', monthStart] as const,
  /** An unfinished review: kept on this device only, erased at sign-out like the rest. */
  draft: (budgetId: string, monthStart: string) => ['budgets', budgetId, 'habits', SHAPE, 'draft', monthStart] as const,
};

/** Whether a query key belongs to spec 006. */
export const isHabitsKey = (key: readonly unknown[]): boolean => key[0] === 'budgets' && key[2] === 'habits';
