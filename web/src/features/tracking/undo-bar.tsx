import { useTranslation } from 'react-i18next';

import { Button } from '@/components/form';
import { Text } from '@/components/text';
import { Card } from '@/components/ui';
import { outbox } from '@/storage/outbox';

import { recordChange } from './mutations';
import { useHeldDeletions } from './use-outbox';

export const UNDO_MS = 10_000;

/** Hides the transaction at once; the server hears of it after 10 s, even if this page is closed meanwhile (FR-019). */
export const deleteLater = (vars: Parameters<typeof recordChange<'delete'>>[1]) => recordChange('delete', vars, { sendAfter: Date.now() + UNDO_MS });

/** "Dépense supprimée — Annuler" while a deletion waits. On every page of the budget. */
export function UndoBar({ budgetId }: { budgetId: string }) {
  const { t } = useTranslation();
  const held = useHeldDeletions(budgetId);
  return (
    <div role="status" className="mx-auto flex w-full max-w-160 flex-col gap-2 px-6 pt-2 empty:hidden desktop:max-w-350">
      {held.map((r) => (
        <Card key={r.seq} className="flex-row items-center py-2">
          <Text className="flex-1">{t('tracking.detail.deleted')}</Text>
          <Button label={t('tracking.detail.undo')} variant="secondary" className="min-h-11" onClick={() => void outbox.discard(r)} />
        </Card>
      ))}
    </div>
  );
}
