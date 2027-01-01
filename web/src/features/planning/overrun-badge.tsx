import { useTranslation } from 'react-i18next';

import { StateBadge } from '@/features/tracking/tracking-cards';

/** A negative "what's left": icon and the word "Dépassement", never color alone (spec 003 FR-032). */
export function OverrunBadge() {
  const { t } = useTranslation();
  return <StateBadge icon="alert" tone="danger" label={t('planning.overrun')} />;
}
