import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { accountApi } from '@/auth/account-api';
import { ApiError } from '@/auth/api-client';
import { useAuth } from '@/auth/auth-store';
import { tellTabs } from '@/auth/tabs';
import { useDialogs } from '@/components/dialogs';
import { storage } from '@/storage/db';
import { eraseBudget } from '@/storage/erase';
import { outbox } from '@/storage/outbox';

import { budgetKeys } from './query-keys';
import { useBudget } from './use-can';

/**
 * Spec 002 FR-031: when the server says a budget is not (or no longer) for this person, everything
 * saved about it leaves the browser. The caller shows "not found", as for any unknown address.
 */
export function useBudgetAccess(budgetId: string) {
  const query = useBudget(budgetId);
  const client = useQueryClient();
  const { setMe } = useAuth();
  const { t } = useTranslation();
  const dialogs = useDialogs();
  const code = query.error instanceof ApiError ? query.error.code : null;
  const lost = code === 'BUDGET_NOT_FOUND' || code === 'VALIDATION_FAILED' || code === 'NOT_FOUND';

  useEffect(() => {
    if (!lost) return;
    void (async () => {
      const db = await storage();
      await db.queries.deleteBudget(budgetId);
      const count = (await outbox.read()).filter((r) => r.budgetId === budgetId).length;
      // Never dropped silently (FR-025).
      if (count) await dialogs.message({ title: t('web.outbox.lostTitle'), body: t('web.outbox.lostBody', { count }) });
      await eraseBudget(db, budgetId);
      await outbox.refresh();
    })().catch(() => undefined);
    tellTabs({ type: 'budget-lost', budgetId });
    client.removeQueries({ queryKey: ['budgets', budgetId], predicate: (q) => q.queryKey[2] !== 'detail' });
    void client.invalidateQueries({ queryKey: budgetKeys.mine });
    void accountApi
      .me()
      .then(setMe)
      .catch(() => undefined);
  }, [lost, budgetId, client, setMe, dialogs, t]);

  return { budget: query.data, lost, query };
}
