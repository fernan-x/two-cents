import { useTranslation } from 'react-i18next';

import { Text } from '@/components/text';

export class NotificationsRefused extends Error {}

/** Asks for the browser's permission. Spec 007 US6 will register this browser; until then nothing could be sent. */
export async function enableNotifications(): Promise<void> {
  throw new NotificationsRefused();
}

/** Says why a notification switch stays off. */
export function NotificationsDenied() {
  const { t } = useTranslation();
  return (
    <Text as="p" type="small">
      {t('web.notificationsNotYet')}
    </Text>
  );
}
