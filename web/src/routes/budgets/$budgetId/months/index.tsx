import { useInfiniteQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link, Outlet, useParams } from 'react-router';

import { errorMessage } from '@/auth/error-message';
import { Amount } from '@/components/amount';
import { ButtonLink, Button, ErrorBanner, FormScreen } from '@/components/form';
import { Icon } from '@/components/icon';
import { Loading } from '@/components/loading';
import { Text } from '@/components/text';
import { Card } from '@/components/ui';
import { useBudget, useCan } from '@/features/budgets/use-can';
import { EmptyNote } from '@/features/mascot/empty-note';
import { planningApi } from '@/features/planning/api';
import { monthTitle } from '@/features/planning/month-label';
import { OverrunBadge } from '@/features/planning/overrun-badge';
import { planningKeys } from '@/features/planning/query-keys';

/** Every month of the budget, newest first, with each member's "what's left" (US7, FR-008). */
export default function Months() {
  const { t, i18n } = useTranslation();
  const budgetId = useParams().budgetId!;
  const budget = useBudget(budgetId).data;
  const canCreate = useCan(budgetId, 'months.create');
  const canImport = useCan(budgetId, 'entries.write');
  const months = useInfiniteQuery({
    queryKey: planningKeys.months(budgetId),
    queryFn: ({ pageParam }) => planningApi.months(budgetId, pageParam ?? undefined),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
  });
  const items = months.data?.pages.flatMap((p) => p.months) ?? [];
  const currency = budget?.currency ?? 'EUR';
  const name = (id: string) => budget?.members.find((m) => m.membershipId === id)?.displayName ?? t('budgets.anonymousFormerMember');
  const root = `/budgets/${budgetId}`;
  return (
    <>
      <FormScreen title={t('planning.list.title')} back={root}>
        {canCreate ? <ButtonLink panel label={t('planning.list.newMonth')} to={`${root}/months/new`} /> : null}
        {canImport ? <ButtonLink variant="secondary" label={t('planning.import.link')} to={`${root}/months/import`} /> : null}
        {months.isPending ? <Loading /> : null}
        <ErrorBanner message={months.error ? errorMessage(t, months.error) : null} />
        {months.data && !items.length ? <EmptyNote budgetId={budgetId} text={t('planning.list.empty')} /> : null}
        {items.map((m) => {
          const title = monthTitle(m, i18n.language);
          return (
            <Card key={m.start} role="group" aria-label={title} className="gap-1">
              <Link to={`${root}/months/${m.start}`} className="flex min-h-11 items-center gap-2 rounded-sm hover:bg-background-selected">
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <Text className="font-semibold">{title}</Text>
                  <Text type="small" color="muted">
                    {t(`planning.status.${m.status}`)}
                  </Text>
                  {m.members.map((s) => (
                    <span key={s.membershipId} className="flex min-h-7 flex-wrap items-center gap-2">
                      <Text type="small" className="min-w-0 flex-1 truncate">
                        {name(s.membershipId)}
                      </Text>
                      {s.overrun ? <OverrunBadge /> : null}
                      <Amount minor={s.whatsLeftMinor} currency={currency} type="smallBold" />
                    </span>
                  ))}
                </span>
                <Icon name="chevR" size={16} className="text-muted-text" />
              </Link>
              <ButtonLink variant="link" label={t('dashboard.months.openDashboard')} aria-label={`${t('dashboard.months.openDashboard')}, ${title}`} to={`${root}?month=${m.start}`} />
              {canCreate ? <ButtonLink panel variant="link" label={t('planning.list.useAsBase')} aria-label={`${t('planning.list.useAsBase')}, ${title}`} to={`${root}/months/new?from=${m.start}`} /> : null}
            </Card>
          );
        })}
        {months.hasNextPage ? <Button variant="secondary" label={t('planning.list.loadMore')} loading={months.isFetchingNextPage} onClick={() => void months.fetchNextPage()} /> : null}
      </FormScreen>
      <Outlet />
    </>
  );
}
