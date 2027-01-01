import { type ReactNode, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Outlet, useLocation, useParams } from 'react-router';

import { errorMessage } from '@/auth/error-message';
import { BackLink } from '@/components/back-link';
import { Button, ErrorBanner, TextField } from '@/components/form';
import { Icon } from '@/components/icon';
import { Loading } from '@/components/loading';
import { PageTitle } from '@/components/page-title';
import { Text } from '@/components/text';
import { Card, ListRow } from '@/components/ui';
import { formatMinor } from '@/features/budgets/format';
import { useBudget, useCan } from '@/features/budgets/use-can';
import { EmptyNote } from '@/features/mascot/empty-note';
import { monthTitle } from '@/features/planning/month-label';
import { MonthUnavailable } from '@/features/planning/month-unavailable';
import { memberName } from '@/features/planning/plan-sections';
import { useMonth } from '@/features/planning/use-month';
import { Chip, ChipRow } from '@/features/tracking/quick-add-form';
import { byDay, filterTransactions, type TransactionFilters } from '@/features/tracking/transaction-filters';
import { TransactionRow } from '@/features/tracking/transaction-row';
import { useMonthTransactions } from '@/features/tracking/use-tracking';
import { cn } from '@/lib/cn';

/**
 * The month's transactions (spec 004 US5, FR-017): newest first by day, filtered and searched here,
 * so also offline. The details of one open beside the list, which keeps its filters and its place.
 * What is searched never goes into the address.
 */
export default function Transactions() {
  const { t, i18n } = useTranslation();
  const params = useParams() as { budgetId: string; monthStart?: string; txnId?: string };
  const { budgetId, txnId } = params;
  const asked = new URLSearchParams(useLocation().search).get('monthStart');
  const current = useBudget(budgetId).data?.currentMonth.start;
  const monthStart = params.monthStart ?? asked ?? current ?? '';
  const list = useMonthTransactions(budgetId, monthStart);
  const month = useMonth(budgetId, monthStart).data;
  const canWrite = useCan(budgetId, 'transactions.write');
  const [f, setF] = useState<TransactionFilters>({});
  const [showFilters, setShowFilters] = useState(false);
  const result = useMemo(() => filterTransactions(list.data?.transactions ?? [], month?.lines ?? [], f), [list.data, month, f]);
  if (!month) return <MonthUnavailable title={t('tracking.list.title')} budgetId={budgetId} monthStart={monthStart} />;

  const set = (patch: TransactionFilters) => setF((old) => ({ ...old, ...patch }));
  const toggle = <K extends keyof TransactionFilters>(key: K, value: TransactionFilters[K]) => set({ [key]: f[key] === value ? null : value } as TransactionFilters);
  const option = <K extends keyof TransactionFilters>(key: K, value: TransactionFilters[K], label: string): ReactNode => (
    <Chip key={String(value)} label={label} selected={f[key] === value} onClick={() => toggle(key, value)} />
  );
  const members = month.members.map((m) => ({ id: m.membershipId, name: memberName(t, month, m.membershipId) }));
  const active = [f.payer, f.member, f.group, f.lineId, f.planned, f.pendingOnly || null].filter((v) => v != null).length;
  return (
    <div className={cn(txnId && 'desktop:pr-100')}>
      <div className="mx-auto flex w-full max-w-160 flex-col gap-4 p-6">
        <div className="desktop:hidden">
          <BackLink to={`/budgets/${budgetId}/months/${monthStart}/tracking`} />
        </div>
        <div className="flex flex-col gap-1">
          <PageTitle name={`${t('tracking.list.title')} · ${monthTitle(month.month, i18n.language)}`}>{t('tracking.list.title')}</PageTitle>
          <Text color="muted">{monthTitle(month.month, i18n.language)}</Text>
        </div>
        <TextField type="search" label={t('tracking.list.search')} value={f.search ?? ''} onChangeText={(search) => set({ search })} autoComplete="off" trailing={<Icon name="search" className="mr-4 text-muted-text" />} />
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" aria-expanded={showFilters} onClick={() => setShowFilters((v) => !v)} className="inline-flex min-h-11 items-center gap-2 rounded-full border bg-background-element px-4 text-sm/5 hover:bg-background-selected">
            <Icon name="sliders" size={16} />
            {active ? t('web.activeFilters', { count: active }) : t('tracking.list.filters')}
            <Icon name={showFilters ? 'chevU' : 'chevD'} size={16} />
          </button>
          {active ? <Button variant="link" label={t('tracking.list.clear')} className="text-sm/5" onClick={() => setF({ search: f.search })} /> : null}
        </div>
        {showFilters ? (
          <Card>
            <ChipRow title={t('tracking.list.payer')}>
              {option('payer', 'joint', t('tracking.jointAccount'))}
              {members.map((m) => option('payer', m.id, m.name))}
            </ChipRow>
            <ChipRow title={t('tracking.list.member')}>{members.map((m) => option('member', m.id, m.name))}</ChipRow>
            <ChipRow title={t('tracking.list.group')}>
              {(['personal', 'recurring_shared', 'one_off_shared'] as const).map((g) => option('group', g, t(`tracking.screen.groups.${g}`)))}
              {option('group', 'unassigned', t('tracking.unassigned'))}
            </ChipRow>
            <ChipRow title={t('tracking.list.line')}>{month.lines.map((l) => option('lineId', l.id, l.label))}</ChipRow>
            <ChipRow title={t('tracking.list.kind')}>
              {option('planned', true, t('tracking.planned'))}
              {option('planned', false, t('tracking.unplanned'))}
              <Chip label={t('tracking.list.pendingOnly')} selected={!!f.pendingOnly} onClick={() => set({ pendingOnly: !f.pendingOnly })} />
            </ChipRow>
          </Card>
        ) : null}

        {list.data ? (
          <>
            <Text as="p" role="status" className="font-semibold">
              {t('tracking.list.total', { amount: formatMinor(result.totalMinor, month.currency, i18n.language) })}
            </Text>
            {result.rows.length === 0 ? <EmptyNote budgetId={budgetId} text={t('tracking.list.empty')} /> : null}
          </>
        ) : list.error ? (
          <>
            <ErrorBanner message={errorMessage(t, list.error)} />
            <Button label={t('common.retry')} loading={list.isFetching} onClick={() => void list.refetch()} />
          </>
        ) : (
          <Loading />
        )}
        {byDay(result.rows).map((day) => (
          <Card key={day.date} className="gap-1">
            <Text as="h2" type="smallBold" className="pb-1 first-letter:uppercase">
              {new Date(`${day.date}T12:00:00Z`).toLocaleDateString(i18n.language === 'en' ? 'en-GB' : 'fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}
            </Text>
            <ul>
              {day.rows.map((r) => (
                <TransactionRow key={r.id} row={r} month={month} current={r.id === txnId} to={`/budgets/${budgetId}/transactions/${r.id}?monthStart=${monthStart}`} />
              ))}
            </ul>
          </Card>
        ))}
        <Card className="gap-0 py-2">
          {canWrite ? <ListRow icon="doc" title={t('tracking.import.title')} to={`/budgets/${budgetId}/transactions/import`} /> : null}
          <ListRow divider={canWrite} icon="repeat" title={t('tracking.recurring.title')} to={`/budgets/${budgetId}/recurring`} />
        </Card>
      </div>
      <Outlet context={{ budgetId, monthStart, month, rows: list.data?.transactions } satisfies TransactionsOutlet} />
    </div>
  );
}

/** What the list gives to the details beside it. */
export interface TransactionsOutlet {
  budgetId: string;
  monthStart: string;
  month: NonNullable<ReturnType<typeof useMonth>['data']>;
  rows: NonNullable<ReturnType<typeof useMonthTransactions>['data']>['transactions'] | undefined;
}
