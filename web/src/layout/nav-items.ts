import type { BudgetDetail } from '@two-cents/shared/contracts';
import type { TFunction } from 'i18next';

import type { IconName } from '@/components/icon';

export interface NavItem {
  icon: IconName;
  title: string;
  to: string;
  /** Current only on this exact address, not below it. */
  exact?: boolean;
}

/** The eight destinations always visible on a desktop (FR-012). Every role may read all of them. */
export function mainDestinations(t: TFunction, budget: Pick<BudgetDetail, 'id' | 'currentMonth'>): NavItem[] {
  const root = `/budgets/${budget.id}`;
  const month = `${root}/months/${budget.currentMonth.start}`;
  return [
    { icon: 'home', title: t('web.dashboard'), to: root, exact: true },
    { icon: 'chart', title: t('dashboard.menu.plan'), to: month, exact: true },
    { icon: 'trend', title: t('tracking.screen.openTracking'), to: `${month}/tracking` },
    { icon: 'receipt', title: t('tracking.list.title'), to: `${month}/transactions` },
    { icon: 'target', title: t('goals.title'), to: `${root}/goals` },
    { icon: 'calendar', title: t('planning.month.allMonths'), to: `${root}/months`, exact: true },
    { icon: 'users', title: t('budgets.home.members'), to: `${root}/members` },
    { icon: 'settings', title: t('budgets.home.settings'), to: `${root}/settings` },
  ];
}
