import { useTranslation } from 'react-i18next';

import { Text } from '@/components/text';
import { Card } from '@/components/ui';
import { monthTitle } from '@/features/planning/month-label';

import { useDash } from './context';

/** What the recap notification opens onto: savings and envelopes of a Closed month (spec 005 FR-030). */
export function RecapLine() {
  const { t, i18n } = useTranslation();
  const { d, money } = useDash();
  if (d.status !== 'closed') return null;
  const { savedMinor, plannedSavingsMinor } = d.household;
  const savings =
    savedMinor !== '0'
      ? t('dashboard.recap.saved', { amount: money(savedMinor) })
      : plannedSavingsMinor !== '0'
        ? t('dashboard.recap.plannedSavings', { amount: money(plannedSavingsMinor) })
        : null;
  if (!savings && d.envelopes.length === 0) return null;
  return (
    <Card>
      <Text as="h2" type="smallBold">
        {t('dashboard.recap.title', { month: monthTitle({ start: d.monthStart, end: d.monthEnd }, i18n.language) })}
      </Text>
      {savings ? <Text as="p">{savings}</Text> : null}
      {d.envelopes.length ? <Text as="p">{t('dashboard.recap.envelopes', { count: d.envelopesWithinBudget, total: d.envelopes.length })}</Text> : null}
    </Card>
  );
}
