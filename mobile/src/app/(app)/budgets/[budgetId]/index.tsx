import { useQueryClient } from '@tanstack/react-query';
import type { BudgetDetail } from '@two-cents/shared/contracts';
import { addDays, localDateIn } from '@two-cents/shared/domain';
import { type Href, Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { errorMessage } from '@/auth/error-message';
import { Button, ErrorBanner, FormScreen } from '@/components/form';
import { Icon } from '@/components/icon';
import { ThemedText } from '@/components/themed-text';
import { Card, IconBubble } from '@/components/ui';
import { MinTouchTarget, Spacing } from '@/constants/theme';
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
import { RecapLine } from '@/features/dashboard/recap-line';
import { RecentSection } from '@/features/dashboard/recent-section';
import { SavingsSection } from '@/features/dashboard/savings-section';
import { TrendsSection } from '@/features/dashboard/trends-section';
import { UnplannedSection } from '@/features/dashboard/unplanned-section';
import { useDashboard } from '@/features/dashboard/use-dashboard';
import { ReviewBadge, ReviewInvite } from '@/features/habits/review-parts';
import { StreakCard } from '@/features/habits/streak-card';
import { MascotCard } from '@/features/mascot/mascot-card';
import { useIsOnline } from '@/features/planning/online';
import { QUICK_ADD_SIZE } from '@/features/tracking/quick-add-button';
import { SyncBanner } from '@/features/tracking/sync-banner';
import { StateBadge } from '@/features/tracking/tracking-cards';

/** The app's home (spec 005): how is this month going, for me and for us? */
export default function BudgetHome() {
  const { t } = useTranslation();
  const router = useRouter();
  const client = useQueryClient();
  const { budgetId } = useLocalSearchParams<{ budgetId: string }>();
  const budget = useBudget(budgetId);

  // Spec 002 FR-036: this is now the budget to reopen, on every device.
  useFocusEffect(
    useCallback(() => {
      void budgetsApi
        .open(budgetId)
        .then(() => client.invalidateQueries({ queryKey: budgetKeys.mine }))
        .catch(() => undefined);
    }, [budgetId, client]),
  );

  if (budget.data) return <MonthDashboard budget={budget.data} />;
  return (
    <FormScreen>
      <Stack.Screen options={{ title: '' }} />
      {budget.error ? (
        <>
          <ErrorBanner message={errorMessage(t, budget.error)} />
          <Button label={t('common.retry')} loading={budget.isFetching} onPress={() => void budget.refetch()} />
          <Button variant="link" label={t('budgets.home.switch')} onPress={() => router.push(`/budgets/picker?current=${budgetId}` as Href)} />
        </>
      ) : (
        <ActivityIndicator accessibilityLabel={t('common.loading')} />
      )}
    </FormScreen>
  );
}

function MonthDashboard({ budget }: { budget: BudgetDetail }) {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const client = useQueryClient();
  const budgetId = budget.id;
  const params = useLocalSearchParams<{ month?: string }>();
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

  const monthStart = params.month ?? current.start;
  const { data, month, pending, isPending, error, updatedAt, refetch } = useDashboard(budgetId, monthStart);
  const d = data?.state === 'ready' ? data : null;
  const invite = data?.state === 'no_plan' ? data.invite : (d?.planInvite ?? null);
  const period = data
    ? { start: data.monthStart, end: data.monthEnd }
    : monthStart === current.start
      ? current
      : { start: monthStart, end: addDays(monthStart, 27) };
  const setMonth = (start: string) => router.setParams({ month: start === current.start ? undefined : start });
  // Someone who left the household cannot stay selected.
  const shown = who !== null && d?.members.some((m) => m.membershipId === who) ? who : null;
  const stale = !!data && (!!error || !online);
  // Under the figures, never above them (spec 006 FR-005).
  const habits =
    monthStart === current.start || d?.status === 'active' ? (
      <>
        <ReviewInvite budgetId={budgetId} />
        {/* The dog reacts to the current month only. */}
        {monthStart === current.start ? <MascotCard budgetId={budgetId} today={today} d={d} month={month} canWrite={canWrite} /> : null}
        <StreakCard budgetId={budgetId} today={today} canWrite={canWrite} />
      </>
    ) : null;

  return (
    <FormScreen>
      <Stack.Screen
        options={{
          title: budget.name,
          headerShadowVisible: false,
          headerRight: () => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('dashboard.menu.open')}
              hitSlop={8}
              style={styles.headerButton}
              onPress={() => router.push(`/budgets/${budgetId}/menu?month=${monthStart}` as Href)}>
              <Icon name="more" size={22} themeColor="primary" />
            </Pressable>
          ),
        }}
      />
      <MonthHeader budgetId={budgetId} period={period} status={d?.status ?? null} today={today} currentStart={current.start} onMonth={setMonth} />

      {stale ? (
        <ThemedText type="small" themeColor="textSecondary" accessibilityLiveRegion="polite">
          {t('dashboard.status.updatedAt', {
            when: new Intl.DateTimeFormat(i18n.language === 'en' ? 'en-GB' : 'fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(updatedAt),
          })}
        </ThemedText>
      ) : null}
      {pending ? <StateBadge icon="clock" tone="primary" label={t('dashboard.status.pending')} /> : null}
      <SyncBanner budgetId={budgetId} />

      {budget.myIncomeMissing ? (
        <Card style={styles.reminder}>
          <View style={styles.reminderRow} accessible accessibilityRole="summary">
            <IconBubble icon="alert" tone="warning" />
            <ThemedText style={styles.flex}>{t('budgets.home.incomeReminder')}</ThemedText>
          </View>
          <Button label={t('budgets.home.incomeReminderAction')} onPress={() => router.push(`/budgets/${budgetId}/income` as Href)} />
        </Card>
      ) : null}

      {!data && !online ? (
        <Card>
          <ThemedText type="smallBold">{t('dashboard.status.offlineTitle')}</ThemedText>
          <ThemedText themeColor="textSecondary">{t('dashboard.status.offlineBody')}</ThemedText>
        </Card>
      ) : !data && error ? (
        <>
          <ErrorBanner message={errorMessage(t, error)} />
          <Button label={t('common.retry')} onPress={() => void refetch()} />
        </>
      ) : isPending ? (
        <ActivityIndicator accessibilityLabel={t('common.loading')} />
      ) : null}

      {invite ? <NoPlanCard budgetId={budgetId} period={period} invite={invite} /> : null}
      {d ? null : habits}

      {d ? (
        <DashProvider budgetId={budgetId} d={d} who={shown} month={month} canWrite={canWrite} online={online}>
          {d.members.length > 1 ? (
            <ViewSwitch
              members={d.members.map((m) => ({ membershipId: m.membershipId, name: names.nameOf(m.membershipId) }))}
              who={shown}
              onChange={setWho}
            />
          ) : null}
          <RecapLine />
          <ReviewBadge budgetId={budgetId} monthStart={d.monthStart} />
          <Headline />
          {habits}
          {/* A plan without any transaction: say how to start, right under the planned figures. */}
          {d.recent.length === 0 && d.status !== 'closed' && canWrite ? <EmptySection text={t('dashboard.empty.transactions')} /> : null}
          <AlertsSection />
          <EnvelopesSection />
          <GroupsSection />
          <UnplannedSection />
          <SavingsSection />
          {d.recent.length > 0 || d.status === 'closed' || !canWrite ? <RecentSection /> : null}
          <TrendsSection onMonth={setMonth} />
        </DashProvider>
      ) : null}
      {/* The last row stays reachable under the "+". */}
      <View style={{ height: QUICK_ADD_SIZE }} />
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  headerButton: { minWidth: MinTouchTarget, minHeight: MinTouchTarget, alignItems: 'center', justifyContent: 'center' },
  reminder: { gap: Spacing.three },
  reminderRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two + Spacing.one },
});
