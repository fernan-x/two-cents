import type { ChangeView } from '@two-cents/shared/contracts';
import type { TFunction } from 'i18next';

import { formatMinor } from '@/features/budgets/format';

/**
 * One history entry as a sentence (FR-035): "Fabien a modifié Courses de 280,00 € à 300,00 €".
 * Built from the structured record so it follows the person's language (Principle VI). A private
 * line of someone else only says that a private line changed. The person concerned is named when
 * someone else made the change (spec 008 FR-016).
 */
export function historySentence(
  change: ChangeView,
  options: { t: TFunction; currency: string; language: string },
): string {
  const { t, currency, language } = options;
  const actor =
    change.actor?.displayName ??
    (change.actor?.formerMember ? t('budgets.anonymousFormerMember') : t('planning.history.someone'));
  const other = change.actor && change.owner && change.owner.membershipId !== change.actor.membershipId ? change.owner : null;
  const name = other ? (other.displayName ?? t('budgets.anonymousFormerMember')) : null;
  const label = name && change.entity !== 'income' ? t('planning.ownedLabel', { label: change.label ?? '', name }) : (change.label ?? '');
  const field = (name: string) => change.changes.find((c) => c.field === name);
  const money = (minor: string | null | undefined) => (minor ? formatMinor(minor, currency, language) : '');

  if (change.entity === 'transaction') {
    // Spec 004 FR-020: transactions, with the private variant for another member's private line.
    if (change.private) return t('tracking.history.transaction_private', { actor });
    if (change.cause === 'recurring') return t('tracking.history.transaction_recurring', { label });
    if (change.cause === 'import') return t('tracking.history.transaction_imported', { actor, label });
    const amount = field('amountMinor');
    if (change.action === 'created')
      return t('tracking.history.transaction_created', { actor, label, amount: money(amount?.new) });
    if (change.action === 'deleted')
      return t('tracking.history.transaction_deleted', { actor, label, amount: money(amount?.old) });
    if (amount)
      return t('tracking.history.transaction_updated_amount', { actor, label, old: money(amount.old), new: money(amount.new) });
    return t('tracking.history.transaction_updated', { actor, label });
  }
  if (change.entity === 'settlement')
    return t('tracking.history.settlement_created', { actor, amount: money(field('amountMinor')?.new) });
  if (change.entity === 'recurring_rule') return t('tracking.history.recurring_rule', { actor, label });
  if (change.cause === 'import') return t('planning.history.cause_import');
  if (change.private) return t('planning.history.line_private', { actor });
  if (change.cause === 'recompute') return t('planning.history.cause_recompute', { label });

  switch (change.entity) {
    case 'line': {
      if (change.cause === 'propagation') return t('planning.history.cause_propagation', { actor, label });
      if (change.action === 'created') return t('planning.history.line_created', { actor, label });
      if (change.action === 'deleted') return t('planning.history.line_deleted', { actor, label });
      const total = field('totalMinor');
      if (total)
        return t('planning.history.line_updated_amount', { actor, label, old: money(total.old), new: money(total.new) });
      return t('planning.history.line_updated', { actor, label });
    }
    case 'income': {
      const amount = field('amountMinor');
      const kind =
        change.action === 'created' || change.action === 'deleted' || change.action === 'confirmed' ? change.action : amount ? 'updated' : 'updated_other';
      return t(name ? `planning.history.income_${kind}_for` : `planning.history.income_${kind}`, {
        actor,
        name,
        label: label || t('planning.defaultIncome'),
        old: money(amount?.old),
        new: money(amount?.new),
      });
    }
    case 'month': {
      const transfer = field('transferDone');
      if (transfer)
        return transfer.new
          ? t('planning.history.transfer_done', { actor, amount: money(transfer.new) })
          : t('planning.history.transfer_undone', { actor });
      return t(`planning.history.month_${change.action}`, { actor });
    }
    case 'order':
      return name ? t('planning.history.order_reordered_for', { actor, name }) : t('planning.history.order_reordered', { actor });
  }
}
