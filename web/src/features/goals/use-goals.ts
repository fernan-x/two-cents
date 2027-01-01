import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { GoalsView } from '@two-cents/shared/contracts';

import { habitsKeys } from '@/features/habits/query-keys';

import { goalsApi } from './api';

const GOALS_POLL_MS = 15_000;

/** The household's goals. Saved for offline use. */
export const goalsQuery = (budgetId: string) => ({
  queryKey: habitsKeys.goals(budgetId),
  queryFn: () => goalsApi.list(budgetId),
});

export const useGoals = (budgetId: string) => useQuery({ ...goalsQuery(budgetId), refetchInterval: GOALS_POLL_MS });

/** A change to the goals; a new jar may already deserve a celebration. */
export function useGoalMutation(budgetId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (run: () => Promise<GoalsView>) => run(),
    onSuccess: async (view) => {
      // A refresh that left before this change must not bring the old goals back.
      await client.cancelQueries({ queryKey: habitsKeys.goals(budgetId) });
      client.setQueryData(habitsKeys.goals(budgetId), view);
      void client.invalidateQueries({ queryKey: habitsKeys.view(budgetId) });
      void client.invalidateQueries({ queryKey: habitsKeys.goalHistory(budgetId) });
    },
  });
}
