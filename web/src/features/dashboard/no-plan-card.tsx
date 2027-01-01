import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { PlanInvite } from '@two-cents/shared/contracts';
import { addDays } from '@two-cents/shared/domain';
import { useTranslation } from 'react-i18next';

import { ApiError } from '@/auth/api-client';
import { errorMessage } from '@/auth/error-message';
import { Button, ButtonLink, ErrorBanner } from '@/components/form';
import { Text } from '@/components/text';
import { Card } from '@/components/ui';
import { MascotSpot } from '@/features/mascot/empty-note';
import { planningApi } from '@/features/planning/api';
import { monthTitle } from '@/features/planning/month-label';
import { useIsOnline } from '@/features/planning/online';
import { planningKeys } from '@/features/planning/query-keys';

import { dashboardKeys } from './query-keys';

/** A month without a plan becomes a one-click invitation (spec 005 US2, FR-025). */
export function NoPlanCard({ budgetId, period, invite }: { budgetId: string; period: { start: string; end: string }; invite: PlanInvite }) {
  const { t, i18n } = useTranslation();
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
  });

  const months = `/budgets/${budgetId}/months`;
  // The start is enough to name an earlier month: its end is at least four weeks later.
  const fromTitle = copyFrom ? monthTitle({ start: copyFrom, end: addDays(copyFrom, 27) }, i18n.language) : null;
  return (
    <Card className="w-full max-w-160 self-center">
      <MascotSpot budgetId={budgetId} size={96} />
      <Text as="h2" type="smallBold">
        {t('dashboard.noPlan.title', { month: monthTitle(period, i18n.language) })}
      </Text>
      <Text as="p" color="muted">
        {t(canCreate ? 'dashboard.noPlan.body' : 'dashboard.noPlan.viewer')}
      </Text>
      {canCreate && copyFrom ? (
        <>
          <Button label={t('dashboard.noPlan.create', { month: fromTitle })} disabled={!online} loading={create.isPending} onClick={() => create.mutate(copyFrom)} />
          <ButtonLink variant="link" label={t('dashboard.noPlan.other')} panel to={`${months}/new?period=${period.start}`} />
        </>
      ) : null}
      {canCreate && !copyFrom ? (
        online ? (
          <>
            <ButtonLink label={t('dashboard.noPlan.scratch')} panel to={`${months}/new?period=${period.start}&source=scratch`} />
            <ButtonLink variant="secondary" label={t('dashboard.noPlan.import')} to={`${months}/import`} />
          </>
        ) : (
          <>
            <Button label={t('dashboard.noPlan.scratch')} disabled />
            <Button variant="secondary" label={t('dashboard.noPlan.import')} disabled />
          </>
        )
      ) : null}
      {canCreate && !online ? (
        <Text as="p" type="small">
          {t('dashboard.noPlan.offline')}
        </Text>
      ) : null}
      <ErrorBanner message={create.error ? errorMessage(t, create.error) : null} />
    </Card>
  );
}
