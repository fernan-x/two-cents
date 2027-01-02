import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { TrackingView } from '@two-cents/shared/contracts';
import { useTranslation } from 'react-i18next';
import { Outlet, useParams } from 'react-router';
import { toast } from 'sonner';

import { errorMessage } from '@/auth/error-message';
import { BackLink } from '@/components/back-link';
import { useDialogs } from '@/components/dialogs';
import { ErrorBanner } from '@/components/form';
import { PageTitle } from '@/components/page-title';
import { Text } from '@/components/text';
import { Card, ListRow, SectionHeader } from '@/components/ui';
import { formatMinor } from '@/features/budgets/format';
import { useCan } from '@/features/budgets/use-can';
import { dashboardKeys } from '@/features/dashboard/query-keys';
import { monthTitle } from '@/features/planning/month-label';
import { MonthUnavailable } from '@/features/planning/month-unavailable';
import { useIsOnline } from '@/features/planning/online';
import { isUsable, memberName, ownedLabel } from '@/features/planning/plan-sections';
import { trackingApi } from '@/features/tracking/api';
import { newId } from '@/features/tracking/ids';
import { type PaidAsPlannedVars, recordChange } from '@/features/tracking/mutations';
import { trackingKeys } from '@/features/tracking/query-keys';
import { BalanceCard, EnvelopeCard, SyncBadge, TotalsSummary, TrackingRow, VoucherCard } from '@/features/tracking/tracking-cards';
import { useOutbox } from '@/features/tracking/use-outbox';
import { useTracking } from '@/features/tracking/use-tracking';
import { cn } from '@/lib/cn';

const GROUPS = ['personal', 'recurring_shared', 'one_off_shared'] as const;

/**
 * Planned vs actual for one month (spec 004 US2, US6, US7): envelopes first, then every line by
 * group, the "Privé" rows of other members, unassigned spending, who owes whom and meal vouchers.
 * An envelope opens beside it.
 */
export default function Tracking() {
  const { t, i18n } = useTranslation();
  const dialogs = useDialogs();
  const client = useQueryClient();
  const { budgetId, monthStart, lineId: open } = useParams() as { budgetId: string; monthStart: string; lineId?: string };
  const { data, month, pending } = useTracking(budgetId, monthStart);
  const waiting = useOutbox(budgetId).flatMap((r) => (r.kind === 'paidAsPlanned' && r.state === 'waiting' ? [(r.payload as PaidAsPlannedVars).lineId] : []));
  const mayRecord = useCan(budgetId, 'transactions.write');
  const online = useIsOnline();
  const settle = useMutation({
    mutationFn: (b: TrackingView['balances'][number]) => trackingApi.settle(budgetId, monthStart, { fromMembershipId: b.from, toMembershipId: b.to, amountMinor: b.amountMinor }),
    onSuccess: async () => {
      toast(t('web.saved'));
      await Promise.all([trackingKeys.tracking(budgetId, monthStart), dashboardKeys.all(budgetId)].map((queryKey) => client.invalidateQueries({ queryKey })));
    },
  });
  if (!data || !month) return <MonthUnavailable title={t('tracking.screen.title')} budgetId={budgetId} monthStart={monthStart} />;

  const { currency } = month;
  const page = `/budgets/${budgetId}/months/${monthStart}`;
  const labelOf = (lineId: string) => {
    const line = month.lines.find((l) => l.id === lineId);
    return line ? ownedLabel(t, month, line) : '';
  };
  const nameOf = (id: string) => memberName(t, month, id);
  const canWrite = mayRecord && month.month.status !== 'closed';
  const writable = (lineId: string) => {
    const line = month.lines.find((l) => l.id === lineId);
    return canWrite && !!line && isUsable(month, line);
  };
  const askSettle = async (b: TrackingView['balances'][number]) => {
    const body = t('tracking.balance.settleConfirm', { from: nameOf(b.from), to: nameOf(b.to), amount: formatMinor(b.amountMinor, currency, i18n.language) });
    if (await dialogs.confirm({ title: t('tracking.balance.markSettled'), body, confirm: t('tracking.balance.markSettled') })) settle.mutate(b);
  };
  const envelopes = data.lines.filter((l) => l.envelope);
  return (
    <div className={cn(open && 'desktop:pr-100')}>
      <div className="mx-auto flex w-full max-w-160 flex-col gap-4 p-6">
        <div className="desktop:hidden">
          <BackLink to={page} />
        </div>
        <div className="flex flex-col gap-1">
          <PageTitle name={`${t('tracking.screen.title')} · ${monthTitle(month.month, i18n.language)}`}>{t('tracking.screen.title')}</PageTitle>
          <Text color="muted">{monthTitle(month.month, i18n.language)}</Text>
        </div>
        {pending ? <SyncBadge /> : null}
        <Card>
          <TotalsSummary heading="h2" title={t('tracking.screen.month')} totals={data.month} currency={currency} />
        </Card>
        <ListRow icon="receipt" title={t('tracking.screen.seeTransactions')} to={`${page}/transactions`} />

        {envelopes.length ? <SectionHeader title={t('tracking.screen.envelopes')} /> : null}
        {envelopes.map((l) => (
          <EnvelopeCard key={l.lineId} label={labelOf(l.lineId)} line={l} currency={currency} to={`${page}/envelope/${l.lineId}`} current={open === l.lineId} />
        ))}

        <SectionHeader title={t('tracking.screen.plannedVsActual')} />
        {GROUPS.map((group) => {
          const lines = data.lines.filter((l) => l.group === group);
          const privates = group === 'personal' ? data.privateAggregates : [];
          if (!lines.length && !privates.length) return null;
          return (
            <Card key={group}>
              <TotalsSummary title={t(`tracking.screen.groups.${group}`)} totals={data.groups.find((g) => g.group === group)!.totals} currency={currency} />
              <ul>
                {lines.map((l) => (
                  <TrackingRow
                    key={l.lineId}
                    label={labelOf(l.lineId)}
                    line={l}
                    currency={currency}
                    sending={waiting.includes(l.lineId)}
                    onPaidAsPlanned={writable(l.lineId) ? () => void recordChange('paidAsPlanned', { budgetId, monthStart, lineId: l.lineId, txnId: newId() }) : undefined}
                  />
                ))}
                {privates.map((p) => (
                  <TrackingRow
                    key={p.membershipId}
                    label={`${t('tracking.private')} · ${nameOf(p.membershipId)}`}
                    currency={currency}
                    line={{ planned: p.plannedMinor, actual: p.actualMinor, difference: null, differencePermille: null }}
                  />
                ))}
              </ul>
            </Card>
          );
        })}

        {data.unassigned.txnCount > 0 ? (
          <Card>
            <ul className="[&>li]:border-t-0">
              <TrackingRow label={t('tracking.unassigned')} currency={currency} line={{ planned: '0', actual: data.unassigned.actual, difference: null, differencePermille: null }} />
            </ul>
            {data.unassigned.needsReviewCount > 0 ? (
              <Text type="small" color="muted">
                {t('tracking.needsReview')} · {data.unassigned.needsReviewCount}
              </Text>
            ) : null}
          </Card>
        ) : null}

        <BalanceCard balances={data.balances} nameOf={nameOf} currency={currency} busy={settle.isPending} onSettle={mayRecord && online ? (b) => void askSettle(b) : undefined} />
        <ErrorBanner message={settle.error ? errorMessage(t, settle.error) : null} />
        <VoucherCard vouchers={data.vouchers} nameOf={nameOf} currency={currency} />
      </div>
      <Outlet />
    </div>
  );
}
