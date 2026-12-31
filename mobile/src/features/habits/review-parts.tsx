import { type Href, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/form';
import { ThemedText } from '@/components/themed-text';
import { Card, IconBubble } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useCan } from '@/features/budgets/use-can';
import { monthTitle } from '@/features/planning/month-label';
import { StateBadge } from '@/features/tracking/tracking-cards';

import { useHabits } from './use-habits';

/** Proposes the review until the month is closed (FR-012). */
export function ReviewInvite({ budgetId }: { budgetId: string }) {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const canClose = useCan(budgetId, 'months.close');
  const review = useHabits(budgetId).data?.review;
  if (!review || !canClose) return null;
  return (
    <Card>
      <View style={styles.row}>
        <IconBubble icon="calendar" />
        <ThemedText style={styles.flex}>{t('habits.review.invite')}</ThemedText>
      </View>
      <Button
        label={t('habits.review.start', { month: monthTitle({ start: review.monthStart, end: review.monthEnd }, i18n.language) })}
        onPress={() => router.push(`/budgets/${budgetId}/months/${review.monthStart}/review` as Href)}
      />
    </Card>
  );
}

/** The badge of a month closed together (FR-017). Its absence is never mentioned. */
export function ReviewBadge({ budgetId, monthStart }: { budgetId: string; monthStart: string }) {
  const { t } = useTranslation();
  const { data } = useHabits(budgetId);
  if (!data?.preferences.badges || !data.reviewedMonths.includes(monthStart)) return null;
  return <StateBadge icon="trophy" tone="primary" label={t('habits.review.badge')} />;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two + Spacing.one },
  flex: { flex: 1 },
});
