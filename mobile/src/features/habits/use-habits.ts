import { useQuery } from '@tanstack/react-query';
import { useIsFocused } from 'expo-router';

import { useAppActive } from '@/features/planning/use-month';

import { habitsApi } from './api';
import { habitsKeys } from './query-keys';

/** The partner's check-in shows within this delay; nobody waits for it, so it is not polled faster. */
const HABITS_POLL_MS = 15_000;

/** The household's streak and reviews, and my own preferences. Saved for offline use. */
export function useHabits(budgetId: string) {
  const focused = useIsFocused();
  const active = useAppActive();
  return useQuery({
    queryKey: habitsKeys.view(budgetId),
    queryFn: () => habitsApi.view(budgetId),
    refetchInterval: focused && active ? HABITS_POLL_MS : false,
    refetchIntervalInBackground: false,
  });
}
