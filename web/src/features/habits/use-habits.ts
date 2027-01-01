import { useQuery } from '@tanstack/react-query';
import type { HabitsView } from '@two-cents/shared/contracts';
import { localDateIn } from '@two-cents/shared/domain';
import { useMemo } from 'react';

import { useBudget } from '@/features/budgets/use-can';
import type { CreateVars, NothingSpentVars } from '@/features/tracking/mutations';
import { useOutbox } from '@/features/tracking/use-outbox';
import type { OutboxRecord } from '@/storage/db';

import { habitsApi } from './api';
import { asOf, checkedIn } from './check-in';
import { habitsKeys } from './query-keys';

/** The partner's check-in shows within this delay; nobody waits for it, so it is not polled faster. */
const HABITS_POLL_MS = 15_000;

/** The view with what waits to be sent: a day is confirmed at once, offline included (FR-022). */
export function withWaiting(view: HabitsView, today: string, unsent: readonly OutboxRecord[]): HabitsView {
  const days = unsent.flatMap((r) => {
    if (r.state !== 'waiting') return [];
    if (r.kind === 'nothingSpent') return [(r.payload as NothingSpentVars).day];
    return r.kind === 'create' ? [(r.payload as CreateVars).body.date] : [];
  });
  const shown = days.includes(today) ? checkedIn(view, today) : asOf(view, today);
  return shown.correctableDay && days.includes(shown.correctableDay) ? { ...shown, correctableDay: null } : shown;
}

/** The household's streak and reviews, and my own preferences, as of today. Saved for offline use. */
export function useHabits(budgetId: string) {
  const query = useQuery({ queryKey: habitsKeys.view(budgetId), queryFn: () => habitsApi.view(budgetId), refetchInterval: HABITS_POLL_MS });
  const timeZone = useBudget(budgetId).data?.timeZone ?? 'Europe/Paris';
  const today = localDateIn(new Date(), timeZone);
  const unsent = useOutbox(budgetId);
  const { data, error } = query;
  return { data: useMemo(() => data && withWaiting(data, today, unsent), [data, today, unsent]), error };
}
