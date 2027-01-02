import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate } from 'react-router';

import { errorMessage } from '@/auth/error-message';
import { Button, ErrorBanner, FormScreen } from '@/components/form';
import { Loading } from '@/components/loading';
import { pickActiveBudget } from '@/features/budgets/active-budget';
import { budgetsApi } from '@/features/budgets/api';
import { pendingInvite, signUpPrompt } from '@/features/budgets/pending-invite';
import { budgetKeys } from '@/features/budgets/query-keys';

/**
 * Entry point once signed in: a held invitation first, then the last budget used, then — right after
 * sign-up — "Vous avez un code d'invitation ?", else "create or join".
 */
export default function AppHome() {
  const { t } = useTranslation();
  const [invite, setInvite] = useState<string | null | undefined>(undefined);
  const mine = useQuery({ queryKey: budgetKeys.mine, queryFn: budgetsApi.mine, refetchOnMount: 'always' });
  // Read once: rendering twice must not lose the answer.
  const [afterSignUp] = useState(() => signUpPrompt.consume());

  useEffect(() => {
    void pendingInvite.peek().then(setInvite);
  }, []);

  if (invite) return <Navigate to={`/i/${invite}`} replace />;
  if (invite === undefined) return <Loading />;
  const active = mine.data && pickActiveBudget(mine.data.budgets);
  if (active) return <Navigate to={`/budgets/${active.id}`} replace />;
  // A saved list can be older than the budget just joined: only the server can say there is none.
  if (mine.isFetching) return <Loading />;
  // Unreachable server: never "create or join" for someone who may have budgets.
  if (!mine.data || mine.isError || mine.isPaused)
    return (
      <FormScreen>
        <ErrorBanner message={errorMessage(t, mine.error)} />
        <Button label={t('common.retry')} loading={mine.isFetching} onClick={() => void mine.refetch()} />
      </FormScreen>
    );
  return <Navigate to={afterSignUp ? '/onboarding/join-code?afterSignUp=1' : '/onboarding/choose'} replace />;
}
