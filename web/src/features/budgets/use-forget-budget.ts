import { useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { useNavigate } from 'react-router';

import { accountApi } from '@/auth/account-api';
import { useAuth } from '@/auth/auth-store';
import { tellTabs } from '@/auth/tabs';
import { storage } from '@/storage/db';
import { eraseBudget } from '@/storage/erase';
import { outbox } from '@/storage/outbox';

import { budgetKeys } from './query-keys';

/** After leaving or deleting a budget: goes home, and everything saved about it leaves the browser (FR-032). */
export function useForgetBudget(budgetId: string): () => Promise<void> {
  const client = useQueryClient();
  const navigate = useNavigate();
  const { setMe } = useAuth();
  return useCallback(async () => {
    // First: home opens the last budget of this list, which must no longer be this one.
    client.setQueryData(budgetKeys.mine, (old: { budgets: { id: string }[] } | undefined) => old && { ...old, budgets: old.budgets.filter((b) => b.id !== budgetId) });
    await client.invalidateQueries({ queryKey: budgetKeys.mine, refetchType: 'all' }).catch(() => undefined);
    await accountApi.me().then(setMe, () => undefined);
    await navigate('/', { replace: true });
    client.removeQueries({ queryKey: ['budgets', budgetId] });
    await storage()
      .then((db) => eraseBudget(db, budgetId))
      .then(() => outbox.refresh())
      .catch(() => undefined);
    tellTabs({ type: 'budget-lost', budgetId });
  }, [client, navigate, setMe, budgetId]);
}
