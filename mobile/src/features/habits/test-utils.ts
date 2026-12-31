import type { HabitsView } from '@two-cents/shared/contracts';

import { BUDGET_ID } from '@/features/dashboard/test-utils';

import { habitsKeys } from './query-keys';

export const habitsView = (over: Partial<HabitsView> = {}): HabitsView => ({
  today: '2026-11-28',
  streak: { current: 12, best: 20, checkedInToday: false, passUsedOn: null },
  correctableDay: null,
  lastCheckIn: '2026-11-27',
  mascot: { name: 'Neige', collar: 'red' },
  celebrations: [],
  review: null,
  reviewedMonths: [],
  preferences: { mascot: true, streak: true, badges: true, nudges: false, nudgeHour: 19 },
  ...over,
});

export const habitsEntry = (over: Partial<HabitsView> = {}): [readonly unknown[], unknown] => [habitsKeys.view(BUDGET_ID), habitsView(over)];
