import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { PlanInvite } from '@two-cents/shared/contracts';
import { addDays } from '@two-cents/shared/domain';
import * as Haptics from 'expo-haptics';
import { type Href, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { ApiError } from '@/auth/api-client';
import { errorMessage } from '@/auth/error-message';
import { Button, ErrorBanner } from '@/components/form';
import { ThemedText } from '@/components/themed-text';
import { Card } from '@/components/ui';
import { MascotSpot } from '@/features/mascot/empty-note';
import { planningApi } from '@/features/planning/api';
import { monthTitle } from '@/features/planning/month-label';
import { useIsOnline } from '@/features/planning/online';
import { planningKeys } from '@/features/planning/query-keys';

import { dashboardKeys } from './query-keys';

/** A month without a plan becomes a one-tap invitation (US2, FR-025). */
export function NoPlanCard({ budgetId, period, invite }: { budgetId: string; period: { start: string; end: string }; invite: PlanInvite }) {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const client = useQueryClient();
  const online = useIsOnline();
  const { copyFrom, canCreate } = invite;

  const create = useMutation({
    mutationFn: async (from: string) => {
      try {
        const detail = await planningApi.createMonth(budgetId, {
          periodStart: period.start,
          source: { kind: 'month', monthStart: from, includeOneOff: false },
        });
        client.setQueryData(planningKeys.month(budgetId, period.start), detail);
      } catch (error) {
        // The partner was faster: their month is the one to show.
        if (!(error instanceof ApiError && error.code === 'MONTH_EXISTS')) throw error;
      }
      void client.invalidateQueries({ queryKey: planningKeys.months(budgetId) });
      await client.invalidateQueries({ queryKey: dashboardKeys.month(budgetId, period.start) });
    },
    onSuccess: () => void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
  });

  const go = (path: string) => router.push(`/budgets/${budgetId}${path}` as Href);
  // The start is enough to name an earlier month: its end is at least four weeks later.
  const fromTitle = copyFrom ? monthTitle({ start: copyFrom, end: addDays(copyFrom, 27) }, i18n.language) : null;
  return (
    <Card>
      <MascotSpot budgetId={budgetId} size={96} />
      <ThemedText type="smallBold" accessibilityRole="header">
        {t('dashboard.noPlan.title', { month: monthTitle(period, i18n.language) })}
      </ThemedText>
      <ThemedText themeColor="textSecondary">{t(canCreate ? 'dashboard.noPlan.body' : 'dashboard.noPlan.viewer')}</ThemedText>
      {canCreate && copyFrom ? (
        <>
          <Button
            label={t('dashboard.noPlan.create', { month: fromTitle })}
            disabled={!online}
            loading={create.isPending}
            onPress={() => create.mutate(copyFrom)}
          />
          <Button variant="link" label={t('dashboard.noPlan.other')} onPress={() => go(`/months/new?period=${period.start}`)} />
        </>
      ) : null}
      {canCreate && !copyFrom ? (
        <>
          <Button label={t('dashboard.noPlan.scratch')} disabled={!online} onPress={() => go(`/months/new?period=${period.start}&source=scratch`)} />
          <Button variant="secondary" label={t('dashboard.noPlan.import')} disabled={!online} onPress={() => go('/months/import')} />
        </>
      ) : null}
      {canCreate && !online ? <ThemedText type="small">{t('dashboard.noPlan.offline')}</ThemedText> : null}
      <ErrorBanner message={create.error ? errorMessage(t, create.error) : null} />
    </Card>
  );
}
