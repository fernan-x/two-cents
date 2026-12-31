import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { RecapPreference } from '@two-cents/shared/contracts';
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, Switch, View } from 'react-native';

import { errorMessage } from '@/auth/error-message';
import { Button, ErrorBanner } from '@/components/form';
import { ThemedText } from '@/components/themed-text';
import { MinTouchTarget, Spacing } from '@/constants/theme';
import { useIsOnline } from '@/features/planning/online';
import { useTheme } from '@/hooks/use-theme';
import { registerForPush } from '@/notifications/push-registration';

import { dashboardApi } from './api';
import { dashboardKeys } from './query-keys';

export class NotificationsRefused extends Error {}

/** Says why a notification switch stays off, and where to change it. */
export function NotificationsDenied() {
  const { t } = useTranslation();
  return (
    <>
      <ThemedText type="small" accessibilityLiveRegion="polite">
        {t('dashboard.recap.denied')}
      </ThemedText>
      <Button variant="link" label={t('dashboard.recap.openSettings')} onPress={() => void Linking.openSettings()} />
    </>
  );
}

/** My own end-of-month notification for this budget, off by default (FR-029). */
export function RecapSetting({ budgetId }: { budgetId: string }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const client = useQueryClient();
  const online = useIsOnline();
  const key = dashboardKeys.recap(budgetId);
  const preference = useQuery({ queryKey: key, queryFn: () => dashboardApi.recap(budgetId) });
  const change = useMutation({
    mutationFn: async (enabled: boolean): Promise<RecapPreference> => {
      // Without the permission the switch would promise something that never comes.
      if (enabled && !(await registerForPush({ prompt: true }))) throw new NotificationsRefused();
      return dashboardApi.setRecap(budgetId, enabled);
    },
    onSuccess: (saved) => client.setQueryData(key, saved),
  });
  const refused = change.error instanceof NotificationsRefused;
  const label = t('dashboard.recap.setting');
  return (
    <View style={styles.block}>
      <View style={styles.row}>
        <View style={styles.flex}>
          <ThemedText type="smallBold">{label}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {t('dashboard.recap.settingHint')}
          </ThemedText>
        </View>
        <Switch
          accessibilityLabel={label}
          value={preference.data?.enabled ?? false}
          disabled={!preference.data || change.isPending || !online}
          onValueChange={(v) => change.mutate(v)}
          trackColor={{ true: theme.primary, false: theme.track }}
        />
      </View>
      {refused ? <NotificationsDenied /> : null}
      <ErrorBanner message={change.error && !refused ? errorMessage(t, change.error) : null} />
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: Spacing.two },
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, minHeight: MinTouchTarget },
});
