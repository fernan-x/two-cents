import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { errorMessage } from '@/auth/error-message';
import { ErrorBanner } from '@/components/form';
import { Text } from '@/components/text';
import { SwitchRow } from '@/components/ui/switch';
import { useIsOnline } from '@/features/planning/online';

import { disableNotifications, enableNotifications, notificationState, NotificationsRefused, type Refusal } from './browser';

/** Says why a notification switch stays off, and what to do about it. Read out when it appears. */
export function NotificationsNotice({ reason }: { reason: Refusal | null }) {
  const { t } = useTranslation();
  return (
    <div role="status" className="empty:hidden">
      {reason ? (
        <Text as="p" type="small">
          {t(`web.push.${reason}`)}
        </Text>
      ) : null}
    </div>
  );
}

const KEY = ['notifications'];

/** Notifications of this browser: accepted or refused here, never asked for at launch (FR-051). */
export function NotificationSetting() {
  const { t } = useTranslation();
  const client = useQueryClient();
  const online = useIsOnline();
  // The member may also change their mind in the browser's own settings.
  const { data: state } = useQuery({ queryKey: KEY, queryFn: notificationState, staleTime: 0, networkMode: 'always' });
  const change = useMutation({
    mutationFn: (on: boolean) => (on ? enableNotifications() : disableNotifications()),
    onSettled: () => client.invalidateQueries({ queryKey: KEY }),
  });
  const refused = change.error instanceof NotificationsRefused ? change.error.reason : null;
  const usable = state === 'on' || state === 'off';
  return (
    <div className="flex flex-col gap-2">
      <SwitchRow label={t('web.push.title')} hint={t('web.push.hint')} checked={state === 'on'} disabled={!usable || change.isPending || !online} onChange={(on) => change.mutate(on)} />
      <NotificationsNotice reason={state && !usable ? state : refused} />
      <ErrorBanner message={change.error && !refused ? errorMessage(t, change.error) : null} />
    </div>
  );
}
