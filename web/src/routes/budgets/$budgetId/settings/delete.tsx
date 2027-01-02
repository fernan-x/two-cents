import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useParams } from 'react-router';

import { errorMessage } from '@/auth/error-message';
import { useUnsentWarning } from '@/auth/unsent';
import { Button, ErrorBanner, FormScreen, TextField } from '@/components/form';
import { Loading } from '@/components/loading';
import { Text } from '@/components/text';
import { budgetsApi } from '@/features/budgets/api';
import { useBudget, useCan } from '@/features/budgets/use-can';
import { useForgetBudget } from '@/features/budgets/use-forget-budget';

/** US6: the owner deletes the budget by typing its exact name (spec 002 FR-037); 30 days to restore it. */
export default function DeleteBudget() {
  const { t } = useTranslation();
  const budgetId = useParams().budgetId!;
  const parent = `/budgets/${budgetId}/settings`;
  const budget = useBudget(budgetId).data;
  const allowed = useCan(budgetId, 'budget.delete');
  const unsentWarning = useUnsentWarning();
  const forget = useForgetBudget(budgetId);
  const [typed, setTyped] = useState('');
  const remove = useMutation({ mutationFn: () => budgetsApi.remove(budgetId, typed), onSuccess: forget });
  if (!budget) return <Loading />;
  if (!allowed) return <Navigate to={parent} replace />;
  const matches = typed === budget.name;
  const submit = async () => {
    if (matches && !remove.isPending && (await unsentWarning(budgetId))) remove.mutate();
  };
  return (
    <FormScreen title={t('budgets.delete.title')} back={parent} onSubmit={() => void submit()}>
      <Text as="p">{t('budgets.delete.explain')}</Text>
      <TextField label={t('budgets.delete.typeName', { name: budget.name })} value={typed} onChangeText={setTyped} autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false} />
      <ErrorBanner message={remove.error ? errorMessage(t, remove.error) : null} />
      <Button type="submit" label={t('budgets.delete.confirm')} variant="danger" disabled={!matches} loading={remove.isPending} />
    </FormScreen>
  );
}
