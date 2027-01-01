import type { BudgetDetail } from '@two-cents/shared/contracts';
import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router';

import { useAuth } from '@/auth/auth-store';
import { Avatar } from '@/components/avatar';
import { Icon } from '@/components/icon';
import { PanelLink } from '@/features/dashboard/panel';
import { cn } from '@/lib/cn';

import { BudgetSwitcher } from './budget-switcher';
import { mainDestinations } from './nav-items';

const itemClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    'flex min-h-11 items-center gap-3 rounded-md px-3 text-[0.9375rem]/5 font-semibold hover:bg-background-selected',
    isActive ? 'bg-background-selected text-primary-text' : 'text-text',
  );

/** Always visible from 1024 px. */
export function SideNav({ budget, menu }: { budget: BudgetDetail; /** Address of the full menu. */ menu: string }) {
  const { t } = useTranslation();
  const { me } = useAuth();
  return (
    <div className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col gap-4 overflow-y-auto border-r bg-background-element p-4 desktop:flex">
      <BudgetSwitcher budgetId={budget.id} name={budget.name} className="border" />
      <nav aria-label={t('web.navigation')}>
        <ul className="flex flex-col gap-1">
          {mainDestinations(t, budget).map((item) => (
            <li key={item.to}>
              <NavLink to={item.to} end={item.exact} className={itemClass}>
                <Icon name={item.icon} />
                {item.title}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      {/* Sharing, recurring transactions and the rest. */}
      <PanelLink to={menu} className={itemClass({ isActive: false })}>
        <Icon name="more" />
        {t('dashboard.menu.open')}
      </PanelLink>
      <NavLink to="/settings" className={(s) => cn(itemClass(s), 'mt-auto')}>
        {me ? (
          <span aria-hidden className="contents">
            <Avatar firstName={me.firstName} avatarKey={me.avatarKey} colorKey={me.colorKey} size={28} />
          </span>
        ) : null}
        {t('budgets.home.account')}
      </NavLink>
    </div>
  );
}
