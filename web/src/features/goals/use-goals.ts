import { habitsKeys } from '@/features/habits/query-keys';

import { goalsApi } from './api';

/** The household's goals. Saved for offline use. */
export const goalsQuery = (budgetId: string) => ({
  queryKey: habitsKeys.goals(budgetId),
  queryFn: () => goalsApi.list(budgetId),
});
