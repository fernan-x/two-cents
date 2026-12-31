import type { BudgetDetail, MonthStatus } from '@two-cents/shared/contracts';
import { budgetMonthFor, daysBetween } from '@two-cents/shared/domain';
import type { TFunction } from 'i18next';

import { formatDay } from '@/features/budgets/format';

type Period = { start: string; end: string };

/**
 * The budget month containing `today`. The saved budget may be from last month (app reopened offline
 * on the 1st), so its current month is only trusted while it contains today.
 */
export function currentMonthOf(
  budget: Pick<BudgetDetail, 'currentMonth' | 'monthStartDay' | 'pendingMonthStartDay'>,
  today: string,
): Period {
  const { currentMonth, monthStartDay, pendingMonthStartDay: pending } = budget;
  if (currentMonth.start <= today && today <= currentMonth.end) return currentMonth;
  return budgetMonthFor(today, [
    { effectiveFrom: currentMonth.start, startDay: monthStartDay },
    ...(pending ? [{ effectiveFrom: pending.effectiveFrom, startDay: pending.startDay }] : []),
  ]);
}

/** Where the month stands today, in words (FR-002). */
export function daysText(t: TFunction, period: Period, status: MonthStatus | null, today: string, language: string): string {
  if (status === 'closed') return t('dashboard.days.final');
  if (today < period.start) return t('dashboard.days.starts', { date: formatDay(period.start, language) });
  if (today > period.end) return t('dashboard.days.ended');
  const left = daysBetween(today, period.end);
  return left === 0 ? t('dashboard.days.last') : t('dashboard.days.left', { count: left });
}
