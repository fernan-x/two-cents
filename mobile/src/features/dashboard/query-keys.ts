/**
 * Bump when the saved shape of a dashboard query changes: older saved data is then ignored instead
 * of misread (spec 005 research R6).
 */
const SHAPE = 1;

/** TanStack Query keys for spec 005, per budget. `month` and `trends` are saved for offline use. */
export const dashboardKeys = {
  all: (budgetId: string) => ['budgets', budgetId, 'dashboard'] as const,
  month: (budgetId: string, monthStart: string) => ['budgets', budgetId, 'dashboard', SHAPE, 'month', monthStart] as const,
  trends: (budgetId: string, monthStart: string) => ['budgets', budgetId, 'dashboard', SHAPE, 'trends', monthStart] as const,
  recap: (budgetId: string) => ['budgets', budgetId, 'dashboard', SHAPE, 'recap'] as const,
};
