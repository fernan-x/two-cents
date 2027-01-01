import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { HabitPreferences, HabitsView } from '@two-cents/shared/contracts';
import { NUDGE_HOURS } from '@two-cents/shared/domain';
import { useTranslation } from 'react-i18next';

import { errorMessage } from '@/auth/error-message';
import { Button, ErrorBanner } from '@/components/form';
import { Text } from '@/components/text';
import { SwitchRow } from '@/components/ui/switch';
import { DayStepper } from '@/features/budgets/components';
import { enableNotifications, NotificationsRefused } from '@/features/notifications/browser';
import { NotificationsNotice } from '@/features/notifications/notification-setting';
import { useIsOnline } from '@/features/planning/online';

import { habitsApi } from './api';
import { habitsKeys } from './query-keys';
import { useHabits } from './use-habits';

/** What I see and hear of this feature, for me only and in this budget (spec 006 FR-025, FR-026). */
export function HabitSettings({ budgetId }: { budgetId: string }) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const online = useIsOnline();
  const preferences = useHabits(budgetId).data?.preferences;
  const change = useMutation({
    mutationFn: async (next: HabitPreferences) => {
      // Without the permission the switch would promise something that never comes.
      if (next.nudges && !preferences?.nudges) await enableNotifications();
      return habitsApi.setPreferences(budgetId, next);
    },
    onSuccess: async (saved) => {
      // A refresh that left before this change must not bring the old values back.
      await client.cancelQueries({ queryKey: habitsKeys.view(budgetId) });
      client.setQueryData<HabitsView>(habitsKeys.view(budgetId), (view) => (view ? { ...view, preferences: saved } : view));
    },
  });
  if (!preferences) return null;
  const disabled = change.isPending || !online;
  const refused = change.error instanceof NotificationsRefused ? change.error.reason : null;
  const set = (over: Partial<HabitPreferences>) => change.mutate({ ...preferences, ...over });
  return (
    <section className="flex flex-col gap-2">
      <div>
        <Text as="h2" type="smallBold">
          {t('habits.settings.title')}
        </Text>
        <Text as="p" type="small" color="muted">
          {t('habits.settings.hint')}
        </Text>
      </div>
      {(['mascot', 'streak', 'badges', 'nudges'] as const).map((key) => (
        <SwitchRow key={key} label={t(`habits.settings.${key}`)} hint={key === 'nudges' ? t('habits.settings.nudgesHint') : undefined} checked={preferences[key]} disabled={disabled} onChange={(on) => set({ [key]: on })} />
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
      <NotificationsNotice reason={refused} />
      <ErrorBanner message={change.error && !refused ? errorMessage(t, change.error) : null} />
      {preferences.mascot || preferences.streak || preferences.badges || preferences.nudges ? (
        <Button variant="link" label={t('habits.settings.allOff')} disabled={disabled} onClick={() => set({ mascot: false, streak: false, badges: false, nudges: false })} />
      ) : null}
    </section>
  );
}
