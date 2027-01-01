import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import { useDialogs } from '@/components/dialogs';
import { outbox } from '@/storage/outbox';

/** Before something that loses changes not sent yet (FR-042): true when there are none, or when the person accepts. */
export function useUnsentWarning(): (budgetId?: string) => Promise<boolean> {
  const { t } = useTranslation();
  const dialogs = useDialogs();
  return useCallback(
    async (budgetId) => {
      const count = (await outbox.read().catch(() => [])).filter((r) => !budgetId || r.budgetId === budgetId).length;
      return count === 0 || dialogs.confirm({ title: t('web.outbox.loseTitle'), body: t('web.outbox.signOutBody', { count }), confirm: t('web.outbox.otherConfirm'), destructive: true });
    },
    [dialogs, t],
  );
}
