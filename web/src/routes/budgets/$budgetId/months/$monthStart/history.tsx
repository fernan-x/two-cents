import { useInfiniteQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';

import { errorMessage } from '@/auth/error-message';
import { Button, ErrorBanner, FormScreen } from '@/components/form';
import { Icon } from '@/components/icon';
import { Loading } from '@/components/loading';
import { Text } from '@/components/text';
import { Card } from '@/components/ui';
import { SwitchRow } from '@/components/ui/switch';
import { formatDate } from '@/features/budgets/format';
import { useBudget } from '@/features/budgets/use-can';
import { EmptyNote } from '@/features/mascot/empty-note';
import { planningApi } from '@/features/planning/api';
import { historySentence } from '@/features/planning/history-sentence';
import { planningKeys } from '@/features/planning/query-keys';
import { cn } from '@/lib/cn';

/**
 * A month's change history (US5, FR-035): changes since the plan was agreed, or everything.
 * Private lines of others only say that a private line changed.
 */
export default function MonthHistory() {
  const { t, i18n } = useTranslation();
  const { budgetId, monthStart } = useParams() as { budgetId: string; monthStart: string };
  const currency = useBudget(budgetId).data?.currency ?? 'EUR';
  const [all, setAll] = useState(false);
  const history = useInfiniteQuery({
    queryKey: planningKeys.history(budgetId, monthStart, all),
    queryFn: ({ pageParam }) => planningApi.history(budgetId, monthStart, { cursor: pageParam ?? undefined, all }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
  });
  const changes = history.data?.pages.flatMap((p) => p.changes) ?? [];
  return (
    <FormScreen title={t('planning.history.title')} back={`/budgets/${budgetId}/months/${monthStart}`}>
      <SwitchRow label={t('planning.history.showAll')} checked={all} onChange={setAll} />
      {history.isPending ? <Loading /> : null}
      <ErrorBanner message={history.error ? errorMessage(t, history.error) : null} />
      {history.data && !changes.length ? <EmptyNote budgetId={budgetId} text={t('planning.history.empty')} /> : null}
      {changes.length ? (
        <Card className="py-2">
          <ul>
            {changes.map((c, i) => (
              <li key={c.id} className={cn('flex min-h-11 items-start gap-2 py-2', i > 0 && 'border-t')}>
                <Icon name={c.private ? 'lock' : 'clock'} size={16} className="mt-1 shrink-0 text-muted-text" />
                <span className="flex min-w-0 flex-col">
                  <Text className="break-words">{historySentence(c, { t, currency, language: i18n.language })}</Text>
                  <Text type="small" color="muted">
                    {formatDate(c.at, i18n.language)}
                  </Text>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
      {history.hasNextPage ? <Button variant="secondary" label={t('planning.history.loadMore')} loading={history.isFetchingNextPage} onClick={() => void history.fetchNextPage()} /> : null}
    </FormScreen>
  );
}
