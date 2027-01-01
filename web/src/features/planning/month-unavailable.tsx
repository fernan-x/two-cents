import { useTranslation } from 'react-i18next';

import { ApiError } from '@/auth/api-client';
import { errorMessage } from '@/auth/error-message';
import { Button, ButtonLink, ErrorBanner, FormScreen } from '@/components/form';
import { Loading } from '@/components/loading';
import { Text } from '@/components/text';
import { Card } from '@/components/ui';
import { useCan } from '@/features/budgets/use-can';

import { useMonth } from './use-month';

/** In place of a page of a month while it loads, when it does not exist yet, or when it cannot be read. */
export function MonthUnavailable({ title, budgetId, monthStart }: { title: string; budgetId: string; monthStart: string }) {
  const { t } = useTranslation();
  const month = useMonth(budgetId, monthStart);
  const canCreate = useCan(budgetId, 'months.create');
  const notFound = month.error instanceof ApiError && month.error.code === 'MONTH_NOT_FOUND';
  return (
    <FormScreen title={title} back={`/budgets/${budgetId}`}>
      {notFound ? (
        <Card>
          <Text>{t('planning.month.notFound')}</Text>
          {canCreate ? <ButtonLink panel label={t('planning.month.create')} to={`/budgets/${budgetId}/months/new?period=${monthStart}`} /> : null}
        </Card>
      ) : month.error && !month.data ? (
        <>
          <ErrorBanner message={errorMessage(t, month.error)} />
          <Button label={t('common.retry')} loading={month.isFetching} onClick={() => void month.refetch()} />
        </>
      ) : (
        <Loading />
      )}
    </FormScreen>
  );
}
