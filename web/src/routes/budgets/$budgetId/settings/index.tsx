import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { BudgetDetail } from '@two-cents/shared/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';
import { toast } from 'sonner';

import { errorMessage } from '@/auth/error-message';
import { Button, ButtonLink, ErrorBanner, FormScreen, TextField } from '@/components/form';
import { Loading } from '@/components/loading';
import { Text } from '@/components/text';
import { budgetsApi } from '@/features/budgets/api';
import { DayStepper } from '@/features/budgets/components';
import { formatDay } from '@/features/budgets/format';
import { budgetKeys } from '@/features/budgets/query-keys';
import { useBudget, useCan } from '@/features/budgets/use-can';
import { RecapSetting } from '@/features/dashboard/recap-setting';
import { HabitSettings } from '@/features/habits/habit-settings';
import { useUnsavedGuard } from '@/layout/unsaved-guard';
import { onSubmit } from '@/lib/on-submit';

/** US6: name, month start day (from next month, spec 002 FR-005), currency (until amounts exist, FR-006). */
export default function BudgetSettings() {
  const { t } = useTranslation();
  const budgetId = useParams().budgetId!;
  const budget = useBudget(budgetId).data;
  const canDelete = useCan(budgetId, 'budget.delete');
  if (!budget) return <Loading />;
  return (
    <FormScreen title={t('budgets.settings.title')} back={`/budgets/${budgetId}`}>
      <SettingsForm budget={budget} />
      <RecapSetting budgetId={budgetId} />
      <HabitSettings budgetId={budgetId} />
      {canDelete ? <ButtonLink label={t('budgets.settings.delete')} variant="link" to={`/budgets/${budgetId}/settings/delete`} /> : null}
    </FormScreen>
  );
}

const valuesOf = (b: BudgetDetail) => ({ name: b.name, startDay: b.pendingMonthStartDay?.startDay ?? b.monthStartDay, currency: b.currency });

function SettingsForm({ budget }: { budget: BudgetDetail }) {
  const { t, i18n } = useTranslation();
  const client = useQueryClient();
  const canEdit = useCan(budget.id, 'budget.settings.edit');
  /** What the form started from: only what this person changed is sent. */
  const [base, setBase] = useState(budget);
  const [values, setValues] = useState(() => valuesOf(budget));
  const before = valuesOf(base);
  const name = values.name.trim();
  const dirty = name !== before.name || values.startDay !== before.startDay || values.currency !== before.currency;
  // Nothing typed yet: follow what another member changes.
  if (budget !== base && !dirty) {
    setBase(budget);
    setValues(valuesOf(budget));
  }
  useUnsavedGuard(dirty);
  const save = useMutation({
    mutationFn: () =>
      budgetsApi.update(budget.id, {
        ...(name !== before.name ? { name } : {}),
        ...(values.startDay !== before.startDay ? { monthStartDay: values.startDay } : {}),
        ...(values.currency !== before.currency ? { currency: values.currency } : {}),
      }),
    onSuccess: (detail) => {
      client.setQueryData(budgetKeys.detail(budget.id), detail);
      setBase(detail);
      setValues(valuesOf(detail));
      void client.invalidateQueries({ queryKey: budgetKeys.mine });
      toast(t('budgets.settings.saved'));
    },
  });
  const valid = dirty && name !== '' && /^[A-Z]{3}$/.test(values.currency);
  const pending = budget.pendingMonthStartDay;
  const set = (change: Partial<typeof values>) => setValues((v) => ({ ...v, ...change }));
  return (
    <form noValidate onSubmit={onSubmit(() => canEdit && valid && !save.isPending && save.mutate())} className="flex flex-col gap-4">
      {!canEdit ? (
        <Text as="p" type="small" color="muted">
          {t('budgets.settings.readOnly')}
        </Text>
      ) : null}
      <TextField label={t('budgets.settings.name')} value={values.name} onChangeText={(v) => set({ name: v })} readOnly={!canEdit} maxLength={60} autoComplete="off" />
      <DayStepper label={t('budgets.settings.startDay')} value={values.startDay} disabled={!canEdit} onChange={(startDay) => set({ startDay })} />
      <Text as="p" role="status" type="small" className="empty:hidden">
        {pending ? t('budgets.settings.pendingStartDay', { day: pending.startDay, date: formatDay(pending.effectiveFrom, i18n.language, true) }) : null}
      </Text>
      <TextField
        label={t('budgets.settings.currency')}
        value={values.currency}
        onChangeText={(v) => set({ currency: v.toUpperCase() })}
        readOnly={!canEdit || budget.currencyLocked}
        autoCapitalize="characters"
        autoComplete="off"
        maxLength={3}
        hint={budget.currencyLocked ? t('budgets.settings.currencyLocked') : undefined}
      />
      <ErrorBanner message={save.error ? errorMessage(t, save.error) : null} />
      {canEdit ? <Button type="submit" label={t('budgets.settings.save')} disabled={!valid} loading={save.isPending} /> : null}
    </form>
  );
}
