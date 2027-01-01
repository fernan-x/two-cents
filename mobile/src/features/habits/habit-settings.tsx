import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { HabitPreferences, HabitsView } from '@two-cents/shared/contracts';
import { NUDGE_HOURS } from '@two-cents/shared/domain';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Switch, View } from 'react-native';

import { errorMessage } from '@/auth/error-message';
import { Button, ErrorBanner } from '@/components/form';
import { ThemedText } from '@/components/themed-text';
import { MinTouchTarget, Spacing } from '@/constants/theme';
import { DayStepper } from '@/features/budgets/components';
import { NotificationsDenied, NotificationsRefused } from '@/features/dashboard/recap-setting';
import { useIsOnline } from '@/features/planning/online';
import { useTheme } from '@/hooks/use-theme';
import { registerForPush } from '@/notifications/push-registration';

import { habitsApi } from './api';
import { habitsKeys } from './query-keys';
import { useHabits } from './use-habits';

/** What I see and hear of this feature, for me only and in this budget (FR-025, FR-026). */
export function HabitSettings({ budgetId }: { budgetId: string }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const client = useQueryClient();
  const online = useIsOnline();
  const preferences = useHabits(budgetId).data?.preferences;
  const change = useMutation({
    mutationFn: async (next: HabitPreferences) => {
      // Without the permission the switch would promise something that never comes.
      if (next.nudges && !preferences?.nudges && !(await registerForPush({ prompt: true }))) throw new NotificationsRefused();
      return habitsApi.setPreferences(budgetId, next);
    },
    onSuccess: (saved) =>
      client.setQueryData<HabitsView>(habitsKeys.view(budgetId), (view) => (view ? { ...view, preferences: saved } : view)),
  });
  if (!preferences) return null;
  const disabled = change.isPending || !online;
  const refused = change.error instanceof NotificationsRefused;
  const set = (over: Partial<HabitPreferences>) => change.mutate({ ...preferences, ...over });

  return (
    <View style={styles.block}>
      <View>
        <ThemedText type="smallBold" accessibilityRole="header">
          {t('habits.settings.title')}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {t('habits.settings.hint')}
        </ThemedText>
      </View>
      {(['mascot', 'streak', 'badges', 'nudges'] as const).map((key) => (
        <View key={key} style={styles.row}>
          <View style={styles.flex}>
            <ThemedText>{t(`habits.settings.${key}`)}</ThemedText>
            {key === 'nudges' ? (
              <ThemedText type="small" themeColor="textSecondary">
                {t('habits.settings.nudgesHint')}
              </ThemedText>
            ) : null}
          </View>
          <Switch
            accessibilityLabel={t(`habits.settings.${key}`)}
            value={preferences[key]}
            disabled={disabled}
            onValueChange={(on) => set({ [key]: on })}
            trackColor={{ true: theme.primary, false: theme.track }}
          />
        </View>
      ))}
      {preferences.nudges ? (
        <DayStepper
          label={t('habits.settings.hour')}
          value={preferences.nudgeHour}
          min={NUDGE_HOURS.min}
          max={NUDGE_HOURS.max}
          valueText={t('habits.settings.hourValue', { hour: preferences.nudgeHour })}
          disabled={disabled}
          onChange={(nudgeHour) => set({ nudgeHour })}
        />
      ) : null}
      {refused ? <NotificationsDenied /> : null}
      <ErrorBanner message={change.error && !refused ? errorMessage(t, change.error) : null} />
      {preferences.mascot || preferences.streak || preferences.badges || preferences.nudges ? (
        <Button
          variant="link"
          label={t('habits.settings.allOff')}
          disabled={disabled}
          onPress={() => set({ mascot: false, streak: false, badges: false, nudges: false })}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: Spacing.two },
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, minHeight: MinTouchTarget },
});
