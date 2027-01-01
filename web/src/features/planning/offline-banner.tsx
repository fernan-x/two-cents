import { useTranslation } from 'react-i18next';

import { Icon } from '@/components/icon';
import { Text } from '@/components/text';

import { useIsOnline } from './online';

/** "Hors ligne — modifications indisponibles", shown only while offline. */
export function OfflineBanner() {
  const { t } = useTranslation();
  const online = useIsOnline();
  return (
    <div role="status" className="empty:hidden">
      {online ? null : (
        <p className="flex items-center gap-2 rounded-md border bg-background-element p-3">
          <Icon name="alert" size={18} />
          <Text type="smallBold">{t('planning.offline')}</Text>
        </p>
      )}
    </div>
  );
}
