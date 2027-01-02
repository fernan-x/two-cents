import { useQueryClient } from '@tanstack/react-query';
import type { BudgetDetail } from '@two-cents/shared/contracts';
import { addDays, localDateIn } from '@two-cents/shared/domain';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Outlet, useParams, useSearchParams } from 'react-router';

import { errorMessage } from '@/auth/error-message';
import { Button, ButtonLink, ErrorBanner } from '@/components/form';
import { Loading } from '@/components/loading';
import { Text } from '@/components/text';
import { Card, IconBubble } from '@/components/ui';
import { budgetsApi } from '@/features/budgets/api';
import { budgetKeys } from '@/features/budgets/query-keys';
import { useBudget, useCan } from '@/features/budgets/use-can';
import { AlertsSection } from '@/features/dashboard/alerts-section';
import { DashProvider, useNames } from '@/features/dashboard/context';
import { EmptySection } from '@/features/dashboard/empty-section';
import { EnvelopesSection } from '@/features/dashboard/envelopes-section';
import { GroupsSection } from '@/features/dashboard/groups-section';
import { Headline } from '@/features/dashboard/headline';
import { currentMonthOf } from '@/features/dashboard/month-dates';
import { MonthHeader, ViewSwitch } from '@/features/dashboard/month-header';
import { NoPlanCard } from '@/features/dashboard/no-plan-card';
import type { DashboardOutlet } from '@/features/dashboard/panel';
import { RecapLine } from '@/features/dashboard/recap-line';
import { RecentSection } from '@/features/dashboard/recent-section';
import { SavingsSection } from '@/features/dashboard/savings-section';
import { TrendsSection } from '@/features/dashboard/trends-section';
import { UnplannedSection } from '@/features/dashboard/unplanned-section';
import { useDashboard } from '@/features/dashboard/use-dashboard';
import { GoalsSection } from '@/features/goals/goals-section';
import { ReviewBadge, ReviewInvite } from '@/features/habits/review-parts';
import { StreakCard } from '@/features/habits/streak-card';
import { MascotCard } from '@/features/mascot/mascot-card';
import { useIsOnline } from '@/features/planning/online';
import { StateBadge } from '@/features/tracking/tracking-cards';

/** The app's home (spec 005): how is this month going, for me and for us? */
export default function BudgetHome() {
  const client = useQueryClient();
  const budgetId = useParams().budgetId!;
  // The layout only draws this page once the budget is known.
  const budget = useBudget(budgetId).data;

  // Spec 002 FR-036: this is now the budget to reopen, on every device.
  useEffect(() => {
    void budgetsApi
      .open(budgetId)
      .then(() => client.invalidateQueries({ queryKey: budgetKeys.mine }))
      .catch(() => undefined);
  }, [budgetId, client]);

  return budget ? <MonthDashboard budget={budget} /> : <Loading />;
}

const COLUMN = 'flex min-w-0 flex-col gap-4';

function MonthDashboard({ budget }: { budget: BudgetDetail }) {
  const { t, i18n } = useTranslation();
  const client = useQueryClient();
  const budgetId = budget.id;
  const [params, setParams] = useSearchParams();
  const online = useIsOnline();
  const canWrite = useCan(budgetId, 'entries.write');
  const names = useNames(budgetId);
  const [who, setWho] = useState<string | null>(null);

  const today = localDateIn(new Date(), budget.timeZone);
  const current = currentMonthOf(budget, today);
  // A new month began since the budget was saved: ask for it again.
  const outdated = current.start !== budget.currentMonth.start;
  useEffect(() => {
    if (outdated) void client.invalidateQueries({ queryKey: budgetKeys.detail(budgetId) });
  }, [outdated, budgetId, client]);

  const asked = params.get('month');
  const monthStart = asked && /^\d{4}-\d{2}-\d{2}$/.test(asked) ? asked : current.start;
  const dashboard = useDashboard(budgetId, monthStart);
  const { data, month, pending, isPending, error, updatedAt, refetch } = dashboard;
  const d = data?.state === 'ready' ? data : null;
  const invite = data?.state === 'no_plan' ? data.invite : (d?.planInvite ?? null);
  const period = data
    ? { start: data.monthStart, end: data.monthEnd }
    : monthStart === current.start
      ? current
      : { start: monthStart, end: addDays(monthStart, 27) };
  const setMonth = (start: string) => setParams(start === current.start ? {} : { month: start }, { preventScrollReset: true });
  // Someone who left the household cannot stay selected.
  const shown = who !== null && d?.members.some((m) => m.membershipId === who) ? who : null;
  const stale = !!data && (!!error || !online);
  // Under the figures, never above them (spec 006 FR-005).
  const habits =
    monthStart === current.start || d?.status === 'active' ? (
      <div className={`${COLUMN} empty:hidden desktop:grid desktop:grid-cols-2 desktop:items-start wide:grid-cols-3`}>
        <ReviewInvite budgetId={budgetId} />
        {/* The dog reacts to the current month only. */}
        {monthStart === current.start ? <MascotCard budgetId={budgetId} d={d} month={month} canWrite={canWrite} /> : null}
        <StreakCard budgetId={budgetId} canWrite={canWrite} />
      </div>
    ) : null;

  return (
    <div className="mx-auto flex w-full max-w-160 flex-col gap-4 p-6 desktop:max-w-350">
      <MonthHeader budgetId={budgetId} period={period} status={d?.status ?? null} today={today} currentStart={current.start} onMonth={setMonth} />

      <div role="status" className="contents">
        {stale ? (
          <Text as="p" type="small" color="muted">
            {t('dashboard.status.updatedAt', {
              when: new Intl.DateTimeFormat(i18n.language === 'en' ? 'en-GB' : 'fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(updatedAt),
            })}
          </Text>
        ) : null}
        {pending ? <StateBadge icon="clock" tone="primary" label={t('dashboard.status.pending')} /> : null}
      </div>

      {budget.myIncomeMissing ? (
        <Card className="desktop:flex-row desktop:items-center">
          <span className="flex flex-1 items-center gap-3">
            <IconBubble icon="alert" tone="warning" />
            <Text>{t('budgets.home.incomeReminder')}</Text>
          </span>
          <ButtonLink label={t('budgets.home.incomeReminderAction')} to={`/budgets/${budgetId}/income`} />
        </Card>
      ) : null}

      {!data && !online ? (
        <Card>
          <Text as="h2" type="smallBold">
            {t('dashboard.status.offlineTitle')}
          </Text>
          <Text as="p" color="muted">
            {t('dashboard.status.offlineBody')}
          </Text>
        </Card>
      ) : !data && error ? (
        <>
          <ErrorBanner message={errorMessage(t, error)} />
          <Button label={t('common.retry')} onClick={() => void refetch()} />
        </>
      ) : isPending ? (
        <Loading />
      ) : null}

      {invite ? <NoPlanCard budgetId={budgetId} period={period} invite={invite} /> : null}
      {d ? null : habits}

      {d ? (
        <DashProvider budgetId={budgetId} d={d} who={shown} month={month} canWrite={canWrite} online={online}>
          {d.members.length > 1 ? (
            <ViewSwitch members={d.members.map((m) => ({ membershipId: m.membershipId, name: names.nameOf(m.membershipId) }))} who={shown} onChange={setWho} />
          ) : null}
          <RecapLine />
          <ReviewBadge budgetId={budgetId} monthStart={d.monthStart} />
          <Headline />
          {habits}
          {/* A plan without any transaction: say how to start, right under the planned figures. */}
          {d.recent.length === 0 && d.status !== 'closed' && canWrite ? <EmptySection text={t('dashboard.empty.transactions')} /> : null}
          {/* One column, 2 from 1024 px, 3 from 1440 px. Same order as the phone, but for "unplanned" before the groups, which balances the columns. */}
          <div className={`${COLUMN} desktop:grid desktop:grid-cols-2 desktop:items-start wide:grid-cols-3`}>
            <div className={`${COLUMN} wide:contents`}>
              <div className={COLUMN}>
                <AlertsSection />
                <EnvelopesSection />
                <UnplannedSection />
              </div>
              <div className={COLUMN}>
                <GroupsSection />
              </div>
            </div>
            <div className={COLUMN}>
              <SavingsSection />
              <GoalsSection />
              {d.recent.length > 0 || d.status === 'closed' || !canWrite ? <RecentSection /> : null}
              <TrendsSection />
            </div>
          </div>
        </DashProvider>
      ) : null}
      <Outlet context={{ budgetId, monthStart, currentStart: current.start, dashboard } satisfies DashboardOutlet} />
    </div>
  );
}
