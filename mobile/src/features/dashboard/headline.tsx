import type { DashboardMember } from '@two-cents/shared/contracts';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Card } from '@/components/ui';
import { FontFamily, Spacing } from '@/constants/theme';
import { OverrunBadge } from '@/features/planning/overrun-badge';

import { useDash } from './context';
import { Figure } from './figure';
import { TransferRow } from './transfer-row';

/** The household's five numbers (FR-007). */
function Household() {
  const { t } = useTranslation();
  const { d, money } = useDash();
  const h = d.household;
  return (
    <Card>
      <ThemedText style={styles.title} accessibilityRole="header">
        {t('dashboard.figures.household')}
      </ThemedText>
      <View style={styles.tiles}>
        <Figure layout="tile" figure={{ type: 'income' }} label={t('dashboard.figures.income')} minor={h.countedIncomeMinor} />
        <Figure layout="tile" figure={{ type: 'planned' }} label={t('dashboard.figures.planned')} minor={h.plannedMinor} />
        <Figure layout="tile" figure={{ type: 'spent' }} label={t('dashboard.figures.spent')} minor={h.spentMinor} />
        <Figure
          layout="tile"
          figure={{ type: 'left_over' }}
          label={t(d.status === 'closed' ? 'dashboard.figures.left_over_final' : 'dashboard.figures.left_over')}
          minor={h.leftOverMinor}
        />
        {h.otherIncomeMinor !== '0' ? (
          <Figure layout="tile" figure={{ type: 'other_income' }} label={t('dashboard.figures.other_income')} minor={h.otherIncomeMinor} />
        ) : null}
      </View>
      {h.savedMinor !== '0' ? (
        <ThemedText type="small" themeColor="textSecondary">
          {t('dashboard.figures.spent')} : {t('dashboard.figures.ofWhichSaved', { amount: money(h.savedMinor) })}
        </ThemedText>
      ) : null}
      {h.notTrackedCount > 0 ? (
        <ThemedText type="small" themeColor="textSecondary">
          {t('tracking.screen.notTrackedCount', { count: h.notTrackedCount })}
        </ThemedText>
      ) : null}
    </Card>
  );
}

/** One member: what's left first, it is the number people open the app for (FR-009). */
function Member({ member }: { member: DashboardMember }) {
  const { t } = useTranslation();
  const { nameOf } = useDash();
  const { membershipId } = member;
  const name = nameOf(membershipId);
  return (
    <Card>
      <View style={styles.between}>
        <ThemedText style={styles.title} accessibilityRole="header">
          {name}
        </ThemedText>
        {member.overrun ? <OverrunBadge /> : null}
      </View>
      <Figure big figure={{ type: 'whats_left', membershipId }} label={t('dashboard.figures.whats_left')} name={name} minor={member.whatsLeftMinor} />
      <TransferRow member={member} />
      <Figure
        figure={{ type: 'personal_spent', membershipId }}
        label={t('dashboard.figures.personal_spent')}
        name={name}
        minor={member.personalSpentMinor}
      />
    </Card>
  );
}

export function Headline() {
  const { d, who } = useDash();
  const members = who === null ? d.members : d.members.filter((m) => m.membershipId === who);
  return (
    <>
      {who === null ? <Household /> : null}
      {members.map((m) => (
        <Member key={m.membershipId} member={m} />
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 16, lineHeight: 22, fontFamily: FontFamily.semibold },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', columnGap: Spacing.three, rowGap: Spacing.two },
  between: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
});
