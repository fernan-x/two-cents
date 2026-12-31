import { useTranslation } from 'react-i18next';

import { ThemedText } from '@/components/themed-text';
import { Card } from '@/components/ui';
import { monthTitle } from '@/features/planning/month-label';

import { useDash } from './context';

/** What the recap notification opens onto: savings and envelopes of a Closed month (FR-030). */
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
      <ThemedText type="smallBold" accessibilityRole="header">
        {t('dashboard.recap.title', { month: monthTitle({ start: d.monthStart, end: d.monthEnd }, i18n.language) })}
      </ThemedText>
      {savings ? <ThemedText>{savings}</ThemedText> : null}
      {d.envelopes.length ? (
        <ThemedText>{t('dashboard.recap.envelopes', { count: d.envelopesWithinBudget, total: d.envelopes.length })}</ThemedText>
      ) : null}
    </Card>
  );
}
