import { useTranslation } from 'react-i18next';
import { Outlet, useParams } from 'react-router';

import { errorMessage } from '@/auth/error-message';
import { Button, ButtonLink, ErrorBanner, FormScreen } from '@/components/form';
import { Loading } from '@/components/loading';
import { NotFound } from '@/components/screens';
import { useBudgetAccess } from '@/features/budgets/use-budget-access';
import { QuickAdd } from '@/features/tracking/quick-add';
import { UndoBar } from '@/features/tracking/undo-bar';
import { SyncBanner } from '@/features/tracking/sync-banner';
import { BudgetShell, PlainShell } from '@/layout/app-shell';

/** Every page of one budget. */
export default function BudgetLayout() {
  const { t } = useTranslation();
  const budgetId = useParams().budgetId!;
  const { budget, lost, query } = useBudgetAccess(budgetId);

  if (lost)
    return (
      <PlainShell>
        <NotFound />
      </PlainShell>
    );
  if (!budget)
    return (
      <PlainShell>
        {query.error ? (
          <FormScreen>
            <ErrorBanner message={errorMessage(t, query.error)} />
            <Button label={t('common.retry')} loading={query.isFetching} onClick={() => void query.refetch()} />
            <ButtonLink variant="link" label={t('budgets.home.switch')} to={`/budgets/picker?current=${budgetId}`} />
          </FormScreen>
        ) : (
          <Loading />
        )}
      </PlainShell>
    );
  return (
    <BudgetShell budget={budget} banner={
        <>
          <SyncBanner budgetId={budgetId} />
          <UndoBar budgetId={budgetId} />
        </>
      } floating={<QuickAdd key={budgetId} budget={budget} />}>
      {/* Another budget is another page: nothing typed or chosen carries over. */}
      <Outlet key={budgetId} />
    </BudgetShell>
  );
}
