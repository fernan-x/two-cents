import type { IncomeLineView, MonthDetail } from '@two-cents/shared/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import { errorMessage } from '@/auth/error-message';
import { useDialogs } from '@/components/dialogs';
import { Button, ErrorBanner, TextField } from '@/components/form';
import { Text } from '@/components/text';
import { Card } from '@/components/ui';
import { SwitchRow } from '@/components/ui/switch';
import { formatMinor } from '@/features/budgets/format';
import { useUnsavedGuard } from '@/layout/unsaved-guard';
import { onSubmit } from '@/lib/on-submit';

import { AmountField, amountInputText, readAmount } from './amount-field';
import { planningApi } from './api';
import { askConflict, staleCurrent } from './conflict-dialog';
import { useMonthMutation } from './use-month';

const valuesOf = (income: IncomeLineView | undefined, language: string) => ({
  label: income?.label ?? '',
  amount: income ? amountInputText(income.amountMinor, language) : '',
  counts: income?.countsTowardHousehold ?? true,
  // Spec 004 US7: meal vouchers never count toward the household.
  voucher: income?.isMealVoucher ?? false,
});

/** One income of a person, or a new one when `income` is absent. */
export function IncomeEditor({
  budgetId,
  monthStart,
  currency,
  owner,
  name,
  income,
}: {
  budgetId: string;
  monthStart: string;
  currency: string;
  owner: string;
  /** Theirs, when it is not me. */
  name: string | null;
  income?: IncomeLineView;
}) {
  const { t, i18n } = useTranslation();
  const dialogs = useDialogs();
  // The saved income these fields started from.
  const [base, setBase] = useState(income);
  const [values, setValues] = useState(() => valuesOf(income, i18n.language));
  const [error, setError] = useState<unknown>(null);
  const { label, amount, counts, voucher } = values;
  const dirty = JSON.stringify(values) !== JSON.stringify(valuesOf(base, i18n.language));
  const startFrom = (next: IncomeLineView | undefined) => {
    setBase(next);
    setValues(valuesOf(next, i18n.language));
  };
  // Changed on another device: shown at once, unless something is being typed here.
  if (income && base && income.version > base.version && !dirty) startFrom(income);
  useUnsavedGuard(dirty);

  const read = readAmount(amount, currency);
  const editable = income ? income.editable : true;
  const body = () => ({ amountMinor: read.minor!, countsTowardHousehold: voucher ? false : counts, isMealVoucher: voucher });
  const save = useMonthMutation(budgetId, monthStart, (version?: number) =>
    base
      ? planningApi.updateIncome(budgetId, monthStart, base.id, { expectedVersion: version ?? base.version, label: label.trim() || null, ...body() })
      : planningApi.createIncome(budgetId, monthStart, { membershipId: owner, ...(label.trim() ? { label: label.trim() } : {}), ...body() }),
  );
  const remove = useMonthMutation(budgetId, monthStart, (version?: number) => planningApi.deleteIncome(budgetId, monthStart, base!.id, version ?? base!.version));
  const busy = save.isPending || remove.isPending;

  /** Someone else may have saved first: mine or theirs (FR-034). */
  const run = async (send: (version?: number) => Promise<MonthDetail>, version?: number): Promise<void> => {
    setError(null);
    try {
      const detail = await send(version);
      // Gone when deleted: this form disappears with it.
      const saved = base && detail.incomes.find((i) => i.id === base.id);
      if (saved || !base) startFrom(saved);
      toast(t('web.saved'));
    } catch (e) {
      const current = staleCurrent<IncomeLineView>(e);
      if (!current) return setError(e);
      const choice = await askConflict(dialogs, t, {
        theirs: formatMinor(current.amountMinor, currency, i18n.language),
        mine: read.minor ? formatMinor(read.minor, currency, i18n.language) : '—',
      });
      if (choice === 'mine') return run(send, current.version);
      startFrom(current);
    }
  };

  const title = income ? income.label || t('planning.defaultIncome') : t('planning.income.add');
  const askDelete = async () => {
    const question = { title: t('planning.line.deleteConfirmTitle', { label: title }), body: t('planning.concerns', { name }), confirm: t('planning.income.delete'), cancel: t('planning.line.cancel'), destructive: true };
    if (!name || (await dialogs.confirm(question))) await run(remove.mutateAsync);
  };
  return (
    <Card>
      <form
        noValidate
        aria-label={name ? t('planning.ownedLabel', { label: title, name }) : title}
        onSubmit={onSubmit(() => {
          if (read.minor !== null && editable && !busy && (dirty || !income || income.toConfirm)) void run(save.mutateAsync);
        })}
        className="flex flex-col gap-3">
        {name ? (
          <Text type="small" color="muted">
            {t('planning.forPerson', { name })}
          </Text>
        ) : null}
        {income?.toConfirm ? <Text type="smallBold">{t('planning.income.toConfirm')}</Text> : null}
        <TextField label={t('planning.income.label')} value={label} onChangeText={(v) => setValues({ ...values, label: v })} maxLength={40} autoComplete="off" disabled={!editable} />
        <AmountField label={t('planning.income.amount', { currency })} currency={currency} value={amount} onChange={(v) => setValues({ ...values, amount: v })} disabled={!editable} />
        <SwitchRow label={t('planning.income.counts')} hint={t('planning.income.countsHint')} checked={voucher ? false : counts} disabled={!editable || voucher} onChange={(v) => setValues({ ...values, counts: v })} />
        <SwitchRow label={t('tracking.vouchers.incomeSwitch')} hint={t('tracking.vouchers.incomeHint')} checked={voucher} disabled={!editable} onChange={(v) => setValues({ ...values, voucher: v })} />
        <ErrorBanner message={error ? errorMessage(t, error) : null} />
        {editable ? <Button type="submit" label={t(income ? 'planning.income.save' : 'planning.income.add')} disabled={read.minor === null || busy || (!!income && !dirty && !income.toConfirm)} loading={save.isPending} /> : null}
        {income && editable ? <Button label={t('planning.income.delete')} variant="link" disabled={busy} loading={remove.isPending} onClick={() => void askDelete()} /> : null}
      </form>
    </Card>
  );
}
