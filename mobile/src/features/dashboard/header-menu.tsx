import { type Href, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import type { IconName } from '@/components/icon';
import { Card, ListRow } from '@/components/ui';
import { useDogName, useMascot } from '@/features/mascot/use-mascot';

/** Everything the home screen no longer shows (research R14). */
export function HeaderMenu({ budgetId, monthStart, hasPlan }: { budgetId: string; monthStart: string; hasPlan: boolean }) {
  const { t } = useTranslation();
  const router = useRouter();
  const mascot = useMascot(budgetId);
  const name = useDogName(mascot?.name);
  const budget = `/budgets/${budgetId}`;
  const month = `${budget}/months/${monthStart}`;
  const items: { icon: IconName; title: string; path: string }[] = [
    { icon: 'chart', title: t('dashboard.menu.plan'), path: month },
    ...(hasPlan
      ? [
          { icon: 'trend' as const, title: t('tracking.screen.openTracking'), path: `${month}/tracking` },
          { icon: 'share' as const, title: t('dashboard.menu.share'), path: `${budget}/share?month=${monthStart}` },
        ]
      : []),
    { icon: 'target', title: t('goals.title'), path: `${budget}/goals` },
    ...(mascot ? [{ icon: 'heart' as const, title: name, path: `${budget}/mascot` }] : []),
    { icon: 'calendar', title: t('planning.month.allMonths'), path: `${budget}/months` },
    { icon: 'repeat', title: t('tracking.recurring.title'), path: `${budget}/recurring` },
    { icon: 'users', title: t('budgets.home.members'), path: `${budget}/members` },
    { icon: 'settings', title: t('budgets.home.settings'), path: `${budget}/settings` },
    { icon: 'account', title: t('budgets.home.account'), path: '/settings' },
    { icon: 'switch', title: t('budgets.home.switch'), path: `/budgets/picker?current=${budgetId}` },
  ];
  return (
    <Card style={{ gap: 0 }}>
      {items.map((item, i) => (
        <ListRow
          key={item.path}
          icon={item.icon}
          title={item.title}
          divider={i > 0}
          onPress={() => {
            // The sheet closes first, so "back" from the next screen returns to the dashboard.
            router.back();
            router.push(item.path as Href);
          }}
        />
      ))}
    </Card>
  );
}
