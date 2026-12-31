import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Card, SectionHeader } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { GoalsSection } from '@/features/goals/goals-section';
import { formatPermille } from '@/features/tracking/tracking-cards';

import { useDash } from './context';
import { EmptySection } from './empty-section';
import { Figure } from './figure';

/** What is saved this month, then the household's goals (FR-021, FR-022). */
export function SavingsSection() {
  return (
    <>
      <MonthSavings />
      <GoalsSection />
    </>
  );
}

/** Planned and saved so far, for the household and each member (FR-021). */
function MonthSavings() {
  const { t, i18n } = useTranslation();
  const { d, who, nameOf, openMonth, canWrite } = useDash();
  const h = d.household;
  const title = t('dashboard.savings.title');
  if (h.plannedSavingsMinor === '0' && h.savedMinor === '0') {
    if (!canWrite || d.status === 'closed') return null;
    return (
      <>
        <SectionHeader title={title} />
        <EmptySection text={t('dashboard.empty.savings')} action={t('dashboard.empty.savingsAction')} onAction={() => openMonth()} />
      </>
    );
  }
  const percent = (p: number | null) => (p === null ? '–' : formatPermille(p, i18n.language));
  const members = who === null ? d.members : d.members.filter((m) => m.membershipId === who);
  const notTracked = who === null ? h.savingsNotTrackedCount : members.reduce((n, m) => n + m.savingsNotTrackedCount, 0);
  return (
    <>
      <SectionHeader title={title} />
      <Card>
        {who === null ? (
          <>
            {h.savedPermille !== null || h.plannedSavingsPermille !== null ? (
              <View>
                <ThemedText type="small" themeColor="textSecondary">
                  {t('dashboard.savings.rate')}
                </ThemedText>
                <ThemedText type="smallBold">
                  {t(d.status === 'closed' ? 'dashboard.savings.rateValueFinal' : 'dashboard.savings.rateValue', {
                    saved: percent(h.savedPermille),
                    planned: percent(h.plannedSavingsPermille),
                  })}
                </ThemedText>
              </View>
            ) : null}
            <Savings membershipId={null} name={t('dashboard.figures.household')} planned={h.plannedSavingsMinor} saved={h.savedMinor} />
          </>
        ) : null}
        {members.map((m) => (
          <Savings key={m.membershipId} membershipId={m.membershipId} name={nameOf(m.membershipId)} planned={m.plannedSavingsMinor} saved={m.savedMinor} />
        ))}
        {notTracked > 0 ? (
          <ThemedText type="small" themeColor="textSecondary">
            {t('dashboard.savings.notTracked', { count: notTracked })}
          </ThemedText>
        ) : null}
      </Card>
    </>
  );
}

function Savings({ membershipId, name, planned, saved }: { membershipId: string | null; name: string; planned: string; saved: string }) {
  const { t } = useTranslation();
  return (
    <View>
      <ThemedText type="smallBold">{name}</ThemedText>
      <View style={styles.pair}>
        <Figure layout="tile" figure={{ type: 'savings', side: 'planned', membershipId }} label={t('dashboard.figures.savings_planned')} name={name} minor={planned} />
        <Figure layout="tile" figure={{ type: 'savings', side: 'saved', membershipId }} label={t('dashboard.figures.savings_saved')} name={name} minor={saved} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({ pair: { flexDirection: 'row', flexWrap: 'wrap', columnGap: Spacing.three } });
