import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { errorMessage } from '@/auth/error-message';
import { ErrorBanner } from '@/components/form';
import { SwitchRow } from '@/components/ui/switch';
import { enableNotifications, NotificationsDenied, NotificationsRefused } from '@/features/notifications/enable';
import { useIsOnline } from '@/features/planning/online';

import { dashboardApi } from './api';
import { dashboardKeys } from './query-keys';

/** My own end-of-month notification for this budget, off by default (spec 005 FR-029). */
export function RecapSetting({ budgetId }: { budgetId: string }) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const online = useIsOnline();
  const key = dashboardKeys.recap(budgetId);
  const preference = useQuery({ queryKey: key, queryFn: () => dashboardApi.recap(budgetId) });
  const change = useMutation({
    mutationFn: async (enabled: boolean) => {
      // Without the permission the switch would promise something that never comes.
      if (enabled) await enableNotifications();
      return dashboardApi.setRecap(budgetId, enabled);
    },
    onSuccess: async (saved) => {
      // A refresh that left before this change must not bring the old values back.
      await client.cancelQueries({ queryKey: key });
      client.setQueryData(key, saved);
    },
  });
  const refused = change.error instanceof NotificationsRefused;
  return (
    <div className="flex flex-col gap-2">
      <SwitchRow label={t('dashboard.recap.setting')} hint={t('dashboard.recap.settingHint')} checked={preference.data?.enabled ?? false} disabled={!preference.data || change.isPending || !online} onChange={(on) => change.mutate(on)} />
      <div role="status" className="empty:hidden">
        {refused ? <NotificationsDenied /> : null}
      </div>
      <ErrorBanner message={change.error && !refused ? errorMessage(t, change.error) : null} />
    </div>
  );
}
