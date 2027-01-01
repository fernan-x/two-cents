import { useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/form';
import { ThemedText } from '@/components/themed-text';
import { Card, IconBubble, IconLabel } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { formatDay } from '@/features/budgets/format';
import { runTrackingMutation } from '@/features/tracking/mutations';

import { asOf } from './check-in';
import { useHabits } from './use-habits';

/** The household's shared streak (FR-008 to FR-011). It never says who recorded what (FR-001). */
export function StreakCard({ budgetId, today, canWrite }: { budgetId: string; today: string; canWrite: boolean }) {
  const { t, i18n } = useTranslation();
  const client = useQueryClient();
  const { data } = useHabits(budgetId);
  if (!data?.preferences.streak) return null;
  const { streak, correctableDay } = asOf(data, today);

  const confirm = (day: string) => {
    void Haptics.selectionAsync();
    // Queued like a transaction: works offline, and a refusal waits in "To resolve".
    void runTrackingMutation(client, 'nothingSpent', { budgetId, day }).catch(() => undefined);
  };
  return (
    <Card>
      <View style={styles.row} accessible>
        <IconBubble icon="flame" tone={streak.current > 0 ? 'warning' : 'primary'} />
        <View style={styles.flex}>
          <ThemedText type="smallBold">
            {streak.current > 0 ? t('habits.streak.days', { count: streak.current }) : t('habits.streak.start')}
          </ThemedText>
          {streak.best > 0 ? (
            <ThemedText type="small" themeColor="textSecondary">
              {t('habits.streak.best', { count: streak.best })}
            </ThemedText>
          ) : null}
          <ThemedText type="small" themeColor="textSecondary">
            {streak.passUsedOn
              ? t('habits.streak.passUsed', { date: formatDay(streak.passUsedOn, i18n.language) })
              : t('habits.streak.passFree')}
          </ThemedText>
        </View>
      </View>
      {streak.checkedInToday ? (
        <View accessibilityLiveRegion="polite">
          <IconLabel icon="check" label={t('habits.streak.today')} />
        </View>
      ) : canWrite && !data.preferences.mascot ? (
        // With the dog on, brushing it is this button (FR-022).
        <Button variant="secondary" label={t('habits.streak.nothing')} onPress={() => confirm(today)} />
      ) : null}
      {correctableDay && canWrite ? (
        <>
          <ThemedText type="small">{t('habits.streak.correct')}</ThemedText>
          <Button
            variant="link"
            label={t('habits.streak.nothingOn', { date: formatDay(correctableDay, i18n.language) })}
            onPress={() => confirm(correctableDay)}
          />
        </>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two + Spacing.one },
  flex: { flex: 1 },
});
