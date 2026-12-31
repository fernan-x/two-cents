import type { QueryClient } from '@tanstack/react-query';
import type { BudgetDetail, HabitsView } from '@two-cents/shared/contracts';
import { localDateIn } from '@two-cents/shared/domain';

import { budgetKeys } from '@/features/budgets/query-keys';

import { habitsKeys } from './query-keys';

/** What is saved, on the day it is read: yesterday's check-in says nothing about today. */
export const asOf = (view: HabitsView, today: string): HabitsView =>
  view.today === today ? view : { ...view, today, streak: { ...view.streak, checkedInToday: false } };

/** Today in the budget's time zone; null before the budget is known. */
export function todayOf(client: QueryClient, budgetId: string): string | null {
  const timeZone = client.getQueryData<BudgetDetail>(budgetKeys.detail(budgetId))?.timeZone;
  return timeZone ? localDateIn(new Date(), timeZone) : null;
}

/** Shows today's check-in before the server confirms it; the next answer replaces it. */
export function markCheckedIn(client: QueryClient, budgetId: string): void {
  const today = todayOf(client, budgetId);
  if (!today) return;
  client.setQueryData<HabitsView>(habitsKeys.view(budgetId), (saved) => {
    if (!saved) return saved;
    const view = asOf(saved, today);
    if (view.streak.checkedInToday) return view;
    const current = view.streak.current + 1;
    return { ...view, lastCheckIn: today, streak: { ...view.streak, current, best: Math.max(view.streak.best, current), checkedInToday: true } };
  });
}
