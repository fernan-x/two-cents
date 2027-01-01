import type { Group, MonthAction } from '@two-cents/shared/contracts';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Outlet, useLocation, useMatch, useParams } from 'react-router';

import { ApiError } from '@/auth/api-client';
import { errorMessage } from '@/auth/error-message';
import { BackLink } from '@/components/back-link';
import { useDialogs } from '@/components/dialogs';
import { Button, ButtonLink, ErrorBanner, FormScreen } from '@/components/form';
import { Icon } from '@/components/icon';
import { Loading } from '@/components/loading';
import { PageTitle } from '@/components/page-title';
import { Text } from '@/components/text';
import { Card, ListRow } from '@/components/ui';
import { formatDay } from '@/features/budgets/format';
import { useCan } from '@/features/budgets/use-can';
import { planningApi } from '@/features/planning/api';
import { ConfirmIncomes } from '@/features/planning/confirm-incomes';
import { monthTitle } from '@/features/planning/month-label';
import { OfflineBanner } from '@/features/planning/offline-banner';
import { PlanList } from '@/features/planning/plan-list';
import { type PlanOutlet, type PlanSection, planSections } from '@/features/planning/plan-sections';
import { PlanTable } from '@/features/planning/plan-table';
import { SummaryHeader } from '@/features/planning/summary-header';
import { type LineDraft, useLiveSummary } from '@/features/planning/use-live-summary';
import { useMonth, useMonthMutation } from '@/features/planning/use-month';
import { cn } from '@/lib/cn';
import { useIsDesktop } from '@/lib/use-desktop';

/**
 * One budget month (spec 003 US1 to US5): the live summary, incomes to confirm, the status actions,
 * incomes, then the lines of each group. A table with one column per member from 1024 px. Refreshed
 * every 2 s while open. Read-only for viewers and closed months.
 */
export default function MonthPlan() {
  const { t, i18n } = useTranslation();
  const dialogs = useDialogs();
  const desktop = useIsDesktop();
  const { budgetId, monthStart } = useParams() as { budgetId: string; monthStart: string };
  const root = `/budgets/${budgetId}/months`;
  const page = `${root}/${monthStart}`;
  const lineOpen = useMatch(`${page}/line`) !== null;
  const currentLine = new URLSearchParams(useLocation().search).get('lineId');
  const month = useMonth(budgetId, monthStart);
  const canCreate = useCan(budgetId, 'months.create');
  const [organizing, setOrganizing] = useState(false);
  const [draft, setDraft] = useState<LineDraft | null>(null);
  const [reviewIds, setReviewIds] = useState<string[]>([]);
  const summary = useLiveSummary(month.data, useMemo(() => draft && { line: draft }, [draft]));

  const status = useMonthMutation(budgetId, monthStart, (action: MonthAction) => planningApi.changeStatus(budgetId, monthStart, { action }));
  const reorder = useMonthMutation(budgetId, monthStart, (v: { group: Group; owner?: string; ids: string[] }) =>
    planningApi.reorderLines(budgetId, monthStart, { group: v.group, ownerMembershipId: v.owner, lineIds: v.ids }),
  );

  const data = month.data;
  if (!data || !summary) {
    const notFound = month.error instanceof ApiError && month.error.code === 'MONTH_NOT_FOUND';
    return (
      <FormScreen title={t('planning.month.title')} back={`/budgets/${budgetId}`}>
        {month.isPending ? <Loading /> : null}
        {notFound ? (
          <Card>
            <Text>{t('planning.month.notFound')}</Text>
            {canCreate ? <ButtonLink panel label={t('planning.month.create')} to={`${root}/new?period=${monthStart}`} /> : null}
          </Card>
        ) : month.error ? (
          <>
            <ErrorBanner message={errorMessage(t, month.error)} />
            <Button label={t('common.retry')} loading={month.isFetching} onClick={() => void month.refetch()} />
          </>
        ) : null}
      </FormScreen>
    );
  }

  const me = data.members.find((m) => m.isMe);
  const canEdit = data.can.editShared;
  const mustConfirm = !!me && data.flags.incomesToConfirm.includes(me.membershipId) && canEdit;
  const toReview = new Set([...data.flags.linesNeedReview, ...reviewIds]);
  const needReview = status.error instanceof ApiError && status.error.code === 'LINES_NEED_REVIEW';

  const move = (section: PlanSection, index: number, delta: -1 | 1) => {
    const ids = section.lines.map((l) => l.id);
    const target = index + delta;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target]!, ids[index]!];
    reorder.mutate({ group: section.group, owner: section.owner, ids });
  };
  const changeStatus = async (action: MonthAction) => {
    if (!(await dialogs.confirm({ title: t(`planning.month.${action}`), body: t(`planning.month.${action}Confirm`), confirm: t('planning.month.confirmAction'), cancel: t('planning.line.cancel') }))) return;
    status.mutate(action, {
      onSuccess: () => setReviewIds([]),
      onError: (e) => {
        if (e instanceof ApiError && e.code === 'LINES_NEED_REVIEW') setReviewIds(e.details.lineIds ?? []);
      },
    });
  };

  const view = {
    detail: data,
    summary,
    sections: planSections(t, data, draft),
    incomeAddress: me ? `${page}/income` : undefined,
    lineAddress: (query: string) => `${page}/line?${query}`,
    toReview,
    move: organizing && canEdit ? move : null,
    moving: reorder.isPending,
  };
  return (
    <>
      {/* The line panel takes the right: the plan makes room instead of hiding behind it. */}
      <div className={cn('mx-auto flex w-full max-w-160 flex-col gap-4 p-6 desktop:max-w-350', lineOpen && 'desktop:pr-106')}>
        <div className="desktop:hidden">
          <BackLink to={`/budgets/${budgetId}?month=${monthStart}`} />
        </div>
        <OfflineBanner />
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <PageTitle type="section" className="text-2xl/8">
            {monthTitle(data.month, i18n.language)}
          </PageTitle>
          {canEdit ? (
            <Button variant="link" label={t(organizing ? 'planning.month.organizeDone' : 'planning.month.organize')} aria-pressed={organizing} onClick={() => setOrganizing((v) => !v)} className="px-1 text-sm/5" />
          ) : null}
          <span className="flex w-full flex-wrap items-center justify-between gap-2 desktop:justify-start desktop:gap-4">
            <Text color="muted">
              {t('planning.month.periodLabel', { start: formatDay(data.month.start, i18n.language), end: formatDay(data.month.end, i18n.language, true) })}
            </Text>
            <Text type="smallBold">{t(`planning.status.${data.month.status}`)}</Text>
          </span>
          {!canEdit ? (
            <span className="flex items-center gap-1">
              <Icon name="lock" size={14} className="text-muted-text" />
              <Text type="small" color="muted">
                {t('planning.month.readOnly')}
              </Text>
            </span>
          ) : null}
        </div>

        {desktop ? null : <SummaryHeader members={data.members} summary={summary} currency={data.currency} />}
        <ErrorBanner message={reorder.error ? errorMessage(t, reorder.error) : null} />
        {mustConfirm ? <ConfirmIncomes budgetId={budgetId} monthStart={monthStart} /> : null}
        <div role="status" className="empty:hidden">
          {toReview.size > 0 ? (
            <span className="flex items-center gap-2">
              <Icon name="alert" size={16} className="shrink-0 text-warning" />
              <Text type="smallBold">{t('planning.month.needsReviewBanner', { count: toReview.size })}</Text>
            </span>
          ) : null}
        </div>
        {data.can.changeStatus.length ? (
          <div className="flex flex-col gap-2 desktop:flex-row">
            {data.can.changeStatus.map((action) => (
              <Button key={action} label={t(`planning.month.${action}`)} variant={action === 'activate' ? 'primary' : 'secondary'} loading={status.isPending} onClick={() => void changeStatus(action)} />
            ))}
          </div>
        ) : null}
        <ErrorBanner message={status.error && !needReview ? errorMessage(t, status.error) : null} />

        {desktop ? <PlanTable {...view} currentLine={lineOpen ? currentLine : null} /> : <PlanList {...view} />}

        <Card className="gap-0 py-2 desktop:w-full desktop:max-w-160">
          <ListRow icon="trend" title={t('tracking.screen.openTracking')} to={`${page}/tracking`} />
          <ListRow divider icon="receipt" title={t('tracking.screen.seeTransactions')} to={`${page}/transactions`} />
          <ListRow divider icon="clock" tone="info" title={t('planning.month.history')} to={`${page}/history`} />
          {canEdit ? <ListRow divider icon="copy" title={t('planning.month.saveTemplate')} to={`${root}/templates?fromMonth=${monthStart}`} /> : null}
          <ListRow divider icon="calendar" title={t('planning.month.allMonths')} to={root} />
          <ListRow divider icon="sliders" tone="info" title={t('planning.month.categories')} to={`${root}/categories`} />
        </Card>
      </div>
      <Outlet context={{ budgetId, monthStart, detail: data, setDraft } satisfies PlanOutlet} />
    </>
  );
}
