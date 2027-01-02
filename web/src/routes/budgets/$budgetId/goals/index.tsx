import { useTranslation } from 'react-i18next';
import { Outlet, useParams } from 'react-router';

import { errorMessage } from '@/auth/error-message';
import { Button, ButtonLink, ErrorBanner, FormScreen } from '@/components/form';
import { Loading } from '@/components/loading';
import { Card, SectionHeader } from '@/components/ui';
import { useCan } from '@/features/budgets/use-can';
import { GoalRow } from '@/features/goals/goal-row';
import { useGoals } from '@/features/goals/use-goals';
import { EmptyNote } from '@/features/mascot/empty-note';

/** Shared savings goals (spec 006 US5). */
export default function Goals() {
  const { t } = useTranslation();
  const budgetId = useParams().budgetId!;
  const root = `/budgets/${budgetId}/goals`;
  const canWrite = useCan(budgetId, 'entries.write');
  const { data, error, isFetching, refetch } = useGoals(budgetId);
  const list = (archived: boolean) => {
    const goals = data?.goals.filter((g) => g.archived === archived) ?? [];
    return goals.length ? (
      <ul className="flex flex-col gap-3">
        {goals.map((g) => (
          <li key={g.id}>
            <Card>
              <GoalRow goal={g} currency={data!.currency} to={canWrite ? `${root}/edit?goalId=${g.id}` : undefined} />
            </Card>
          </li>
        ))}
      </ul>
    ) : null;
  };
  const archived = list(true);
  return (
    <>
      <FormScreen title={t('goals.title')} back={`/budgets/${budgetId}`}>
        {data ? (
          <>
            {data.goals.length === 0 ? <EmptyNote budgetId={budgetId} text={t('goals.empty')} /> : null}
            {list(false)}
            {canWrite ? <ButtonLink panel label={t('goals.create')} to={`${root}/edit`} /> : null}
            {archived ? (
              <>
                <SectionHeader title={t('goals.archived')} />
                {archived}
              </>
            ) : null}
            <ButtonLink variant="link" label={t('goals.history.title')} to={`${root}/history`} />
          </>
        ) : error ? (
          <>
            <ErrorBanner message={errorMessage(t, error)} />
            <Button label={t('common.retry')} loading={isFetching} onClick={() => void refetch()} />
          </>
        ) : (
          <Loading />
        )}
      </FormScreen>
      <Outlet />
    </>
  );
}
