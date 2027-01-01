import { useTranslation } from 'react-i18next';

import type { IconName } from '@/components/icon';
import { Card, ListRow } from '@/components/ui';
import { useDogName, useMascot } from '@/features/mascot/use-mascot';

/** Everything the home screen does not show (spec 005 research R14). */
export function HeaderMenu({ budgetId, monthStart, hasPlan }: { budgetId: string; monthStart: string; hasPlan: boolean }) {
  const { t } = useTranslation();
  const mascot = useMascot(budgetId);
  const name = useDogName(mascot?.name);
  const budget = `/budgets/${budgetId}`;
  const month = `${budget}/months/${monthStart}`;
  const items: { icon: IconName; title: string; to: string }[] = [
    { icon: 'chart', title: t('dashboard.menu.plan'), to: month },
    ...(hasPlan
      ? [
          { icon: 'trend' as const, title: t('tracking.screen.openTracking'), to: `${month}/tracking` },
          { icon: 'share' as const, title: t('dashboard.menu.share'), to: `${budget}/share?month=${monthStart}` },
        ]
      : []),
    { icon: 'target', title: t('goals.title'), to: `${budget}/goals` },
    ...(mascot ? [{ icon: 'heart' as const, title: name, to: `${budget}/mascot` }] : []),
    { icon: 'calendar', title: t('planning.month.allMonths'), to: `${budget}/months` },
    { icon: 'repeat', title: t('tracking.recurring.title'), to: `${budget}/recurring` },
    { icon: 'users', title: t('budgets.home.members'), to: `${budget}/members` },
    { icon: 'settings', title: t('budgets.home.settings'), to: `${budget}/settings` },
    { icon: 'account', title: t('budgets.home.account'), to: '/settings' },
    { icon: 'switch', title: t('budgets.home.switch'), to: `/budgets/picker?current=${budgetId}` },
  ];
  return (
    <nav aria-label={t('dashboard.menu.open')}>
      <Card className="gap-0">
        {items.map((item, i) => (
          // Takes the menu's place in the history, so Back returns to the page behind it.
          <ListRow key={item.to} {...item} replace divider={i > 0} />
        ))}
      </Card>
    </nav>
  );
}
