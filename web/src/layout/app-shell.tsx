import type { BudgetDetail } from '@two-cents/shared/contracts';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router';

import { Icon } from '@/components/icon';
import { PanelLink } from '@/features/dashboard/panel';

import { BudgetSwitcher } from './budget-switcher';
import { SideNav } from './side-nav';

/** The menu opens over the month being read. */
export function useMenuAddress(budgetId: string): string {
  const { pathname, search } = useLocation();
  const root = `/budgets/${budgetId}`;
  const month = pathname === root ? new URLSearchParams(search).get('month') : null;
  return `${root}/menu${month ? `?month=${month}` : ''}`;
}

/** First stop of the Tab key: jumps over the navigation. */
export function SkipLink() {
  const { t } = useTranslation();
  return (
    <a href="#content" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-70 focus:rounded-md focus:bg-background-element focus:p-3 focus:font-bold focus:shadow-float">
      {t('web.skip')}
    </a>
  );
}

/** Pages outside a budget: sign-in, account settings, links. */
export function PlainShell({ children }: { children: ReactNode }) {
  return (
    <>
      <SkipLink />
      <main id="content" tabIndex={-1} className="min-h-dvh pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] outline-none">
        {children}
      </main>
    </>
  );
}

/**
 * Every page of one budget: the phone's header and menu below 1024 px, a permanent side navigation
 * from there. Both are in the page and hidden by width, so resizing never rebuilds the content.
 */
export function BudgetShell({ budget, banner, floating, children }: { budget: BudgetDetail; banner?: ReactNode; /** The "+" button. */ floating?: ReactNode; children: ReactNode }) {
  const { t } = useTranslation();
  const menu = useMenuAddress(budget.id);
  return (
    <>
      <SkipLink />
      <div className="flex min-h-dvh">
        <SideNav budget={budget} menu={menu} />
        <div className="flex min-w-0 flex-1 flex-col pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]">
          <header className="sticky top-0 z-30 flex items-center justify-between gap-2 bg-background px-3 pt-[max(0.25rem,env(safe-area-inset-top))] pb-1 desktop:hidden">
            <BudgetSwitcher budgetId={budget.id} name={budget.name} />
            <PanelLink to={menu} aria-label={t('dashboard.menu.open')} className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-primary-text hover:bg-background-selected">
              <Icon name="more" size={22} />
            </PanelLink>
          </header>
          {banner}
          <main id="content" tabIndex={-1} className="flex-1 pb-[calc(5rem+env(safe-area-inset-bottom))] outline-none">
            {children}
          </main>
        </div>
      </div>
      {floating}
    </>
  );
}
