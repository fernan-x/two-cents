import type { HabitsView } from '@two-cents/shared/contracts';

/** What is saved, on the day it is read: yesterday's check-in says nothing about today. */
export const asOf = (view: HabitsView, today: string): HabitsView =>
  view.today === today ? view : { ...view, today, streak: { ...view.streak, checkedInToday: false } };

/** The view once `today` is checked in, before the server confirms it. */
export function checkedIn(saved: HabitsView, today: string): HabitsView {
  const view = asOf(saved, today);
  if (view.streak.checkedInToday) return view;
  const current = view.streak.current + 1;
  return { ...view, lastCheckIn: today, streak: { ...view.streak, current, best: Math.max(view.streak.best, current), checkedInToday: true } };
}
