import { useInfiniteQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Navigate, useParams } from 'react-router';

import { errorMessage } from '@/auth/error-message';
import { Button, ErrorBanner, FormScreen } from '@/components/form';
import { Loading } from '@/components/loading';
import { Text } from '@/components/text';
import { budgetsApi } from '@/features/budgets/api';
import { Card } from '@/features/budgets/components';
import { formatDate } from '@/features/budgets/format';
import { budgetKeys } from '@/features/budgets/query-keys';
import { useBudget, useCan } from '@/features/budgets/use-can';
import { EmptyNote } from '@/features/mascot/empty-note';

/** Spec 002 FR-034: who joined, left, changed roles or settings, and when (owner and Admins). */
export default function History() {
  const { t, i18n } = useTranslation();
  const budgetId = useParams().budgetId!;
  const parent = `/budgets/${budgetId}/members`;
  const budget = useBudget(budgetId).data;
  const allowed = useCan(budgetId, 'members.manage');
  const events = useInfiniteQuery({
    queryKey: budgetKeys.events(budgetId),
    queryFn: ({ pageParam }) => budgetsApi.events(budgetId, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled: allowed,
  });
  if (budget && !allowed) return <Navigate to={parent} replace />;
  const all = events.data?.pages.flatMap((p) => p.events) ?? [];
  return (
    <FormScreen title={t('budgets.history.title')} back={parent}>
      {events.isPending ? <Loading /> : null}
      {events.data && !all.length ? <EmptyNote budgetId={budgetId} text={t('budgets.history.empty')} /> : null}
      <ul className="flex flex-col gap-3 empty:hidden">
        {all.map((e) => (
          <li key={e.id}>
            <Card>
              <Text className="break-words">{t(`budgets.history.events.${e.type}`, { actor: e.actorName ?? t('budgets.history.someone'), target: e.targetName ?? t('budgets.anonymousFormerMember') })}</Text>
              <Text type="small" color="muted">
                {formatDate(e.createdAt, i18n.language)}
              </Text>
            </Card>
          </li>
        ))}
      </ul>
      <ErrorBanner message={events.error ? errorMessage(t, events.error) : null} />
      {events.hasNextPage ? <Button label={t('budgets.history.more')} variant="link" loading={events.isFetchingNextPage} onClick={() => void events.fetchNextPage()} /> : null}
    </FormScreen>
  );
}
