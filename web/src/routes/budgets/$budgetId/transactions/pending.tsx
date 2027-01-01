import type { FullTransactionView } from '@two-cents/shared/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';

import { ApiError } from '@/auth/api-client';
import { errorMessage } from '@/auth/error-message';
import { useDialogs } from '@/components/dialogs';
import { Button, ErrorBanner, FormScreen } from '@/components/form';
import { Text } from '@/components/text';
import { Card } from '@/components/ui';
import { useBudget } from '@/features/budgets/use-can';
import { formatMinor } from '@/features/budgets/format';
import { EmptyNote } from '@/features/mascot/empty-note';
import { planningApi } from '@/features/planning/api';
import { staleCurrent } from '@/features/planning/conflict-dialog';
import { monthStartOf, todayIn } from '@/features/tracking/month-of';
import type { CreateVars, DeleteVars, PatchVars } from '@/features/tracking/mutations';
import { useSyncState } from '@/features/tracking/use-outbox';
import type { OutboxRecord } from '@/storage/db';
import { outbox } from '@/storage/outbox';

/**
 * Changes not sent yet, and those the server refused (spec 004 FR-016): never dropped silently. A
 * closed month offers to reopen it or to record the expense this month.
 */
export default function Pending() {
  const { t, i18n } = useTranslation();
  const dialogs = useDialogs();
  const budgetId = useParams().budgetId!;
  const budget = useBudget(budgetId).data;
  const { waiting, refused } = useSyncState(budgetId);
  const [error, setError] = useState<unknown>(null);

  const nameOf = (r: OutboxRecord) => (r.kind === 'nothingSpent' ? t('habits.streak.nothing') : ((r.payload as Partial<CreateVars>).body?.label ?? t('tracking.detail.title')));

  const resolveClosed = async (r: OutboxRecord) => {
    const details = r.error!.details as { monthStart?: string; canReopen?: boolean };
    // Only a creation can go to another month; an edit or a deletion belongs to its own.
    const choice = await dialogs.choose<'reopen' | 'move'>({
      title: t('tracking.closedMonth.title'),
      body: t('tracking.closedMonth.body'),
      options: [
        ...(details.canReopen && details.monthStart ? [{ value: 'reopen' as const, label: t('tracking.closedMonth.reopen') }] : []),
        ...(r.kind === 'create' ? [{ value: 'move' as const, label: t('tracking.closedMonth.moveToCurrent') }] : []),
      ],
      cancel: t('tracking.closedMonth.cancel'),
    });
    if (!choice || !budget) return;
    setError(null);
    if (choice === 'reopen') {
      try {
        await planningApi.changeStatus(budgetId, details.monthStart!, { action: 'reopen' });
      } catch (e) {
        return setError(e);
      }
      return outbox.retry(r.seq);
    }
    const vars = r.payload as CreateVars;
    const today = todayIn(budget.timeZone);
    // Parts point to the closed month's lines: recorded without a line this month, to review.
    await outbox.retry(r.seq, { ...vars, monthStart: monthStartOf(budget, today), body: { ...vars.body, date: today, parts: [], suggestion: undefined } } satisfies CreateVars);
  };

  /** Someone else changed it first: theirs, or ours on top of theirs. */
  const resolveConflict = async (r: OutboxRecord, theirs: FullTransactionView) => {
    const describe = (label: string, minor: string) => `${label} ${formatMinor(minor, theirs.currency, i18n.language)}`;
    const patch = r.kind === 'patch' ? (r.payload as PatchVars) : null;
    const choice = await dialogs.choose<'mine' | 'theirs'>({
      title: t('planning.conflict.title'),
      body: t('planning.conflict.body', {
        theirs: describe(theirs.label, theirs.amountMinor),
        mine: patch ? describe(patch.body.label ?? theirs.label, patch.body.amountMinor ?? theirs.amountMinor) : t('tracking.detail.delete'),
      }),
      options: [
        { value: 'mine', label: t('planning.conflict.keepMine') },
        { value: 'theirs', label: t('planning.conflict.keepTheirs') },
      ],
    });
    if (choice === 'theirs') await outbox.discard(r);
    if (choice === 'mine')
      await outbox.retry(r.seq, patch ? { ...patch, body: { ...patch.body, expectedVersion: theirs.version } } : ({ ...(r.payload as DeleteVars), expectedVersion: theirs.version } satisfies DeleteVars));
  };

  const discard = async (r: OutboxRecord) => {
    if (await dialogs.confirm({ title: t('web.outbox.discardTitle'), body: nameOf(r), confirm: t('tracking.sync.discard'), destructive: true })) await outbox.discard(r);
  };

  return (
    <FormScreen title={t('tracking.toResolve')} back={`/budgets/${budgetId}`}>
      <ErrorBanner message={error ? errorMessage(t, error) : null} />
      <div role="status" className="contents">
        {waiting.length ? <Text as="p">{t('web.outbox.waiting', { count: waiting.length })}</Text> : refused.length ? null : <EmptyNote budgetId={budgetId} text={t('web.outbox.empty')} />}
      </div>
      {refused.map((r) => {
        const reason = new ApiError(r.error!.code as ApiError['code'], r.error!.status, r.error!.details);
        const theirs = staleCurrent<FullTransactionView>(reason);
        return (
          <Card key={r.seq}>
            <Text as="h2" type="smallBold">
              {nameOf(r)}
            </Text>
            <Text as="p" type="small" color="danger">
              {errorMessage(t, reason)}
            </Text>
            <div className="flex flex-wrap gap-2">
              {reason.code === 'MONTH_CLOSED' ? (
                <Button label={t('tracking.closedMonth.title')} onClick={() => void resolveClosed(r)} />
              ) : theirs ? (
                <Button label={t('web.outbox.compare')} onClick={() => void resolveConflict(r, theirs)} />
              ) : (
                <Button label={t('tracking.sync.retry')} onClick={() => void outbox.retry(r.seq)} />
              )}
              <Button label={t('tracking.sync.discard')} variant="secondary" onClick={() => void discard(r)} />
            </div>
          </Card>
        );
      })}
    </FormScreen>
  );
}
