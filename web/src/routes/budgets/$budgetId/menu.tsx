import { useTranslation } from 'react-i18next';

import { HeaderMenu } from '@/features/dashboard/header-menu';
import { useClosePanel, useDashboardOutlet } from '@/features/dashboard/panel';
import { ResponsivePanel } from '@/layout/responsive-panel';

/** The budget's menu. On a large screen the side navigation already holds its main entries. */
export default function MenuPanel() {
  const { t } = useTranslation();
  const close = useClosePanel();
  const { budgetId, monthStart, dashboard } = useDashboardOutlet();
  return (
    <ResponsivePanel open onClose={close} title={t('dashboard.menu.title')} desktop="side">
      <HeaderMenu budgetId={budgetId} monthStart={monthStart} hasPlan={dashboard.data?.state === 'ready'} />
    </ResponsivePanel>
  );
}
