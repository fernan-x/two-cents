import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { GoalsView } from '@two-cents/shared/contracts';
import { useIsFocused } from 'expo-router';

import { habitsKeys } from '@/features/habits/query-keys';
import { useAppActive } from '@/features/planning/use-month';

import { goalsApi } from './api';

const GOALS_POLL_MS = 15_000;

export const goalsQuery = (budgetId: string) => ({
  queryKey: habitsKeys.goals(budgetId),
  queryFn: () => goalsApi.list(budgetId),
});

/** The household's goals. Saved for offline use. */
export function useGoals(budgetId: string) {
  const focused = useIsFocused();
  const active = useAppActive();
  return useQuery({ ...goalsQuery(budgetId), refetchInterval: focused && active ? GOALS_POLL_MS : false });
}

/** A change to the goals; a new jar may already deserve a celebration. */
export function useGoalMutation(budgetId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (run: () => Promise<GoalsView>) => run(),
    onSuccess: (view) => {
      client.setQueryData(habitsKeys.goals(budgetId), view);
      void client.invalidateQueries({ queryKey: habitsKeys.view(budgetId) });
      void client.invalidateQueries({ queryKey: habitsKeys.goalHistory(budgetId) });
    },
  });
}
