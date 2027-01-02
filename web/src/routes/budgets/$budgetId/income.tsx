import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useNavigate, useParams } from 'react-router';

import { errorMessage } from '@/auth/error-message';
import { Button, ButtonLink, ErrorBanner, FormScreen } from '@/components/form';
import { Icon } from '@/components/icon';
import { Loading } from '@/components/loading';
import { Text } from '@/components/text';
import { budgetsApi } from '@/features/budgets/api';
import { formatDay } from '@/features/budgets/format';
import { useBudget, useCan } from '@/features/budgets/use-can';
import { AmountField, readAmount } from '@/features/planning/amount-field';
import { useUnsavedGuard } from '@/layout/unsaved-guard';

/**
 * Spec 002 FR-024/FR-025a: this month's income, after joining or from the reminder. Everyone in the
 * budget sees it, and the page says so before anything is typed.
 */
export default function Income() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const client = useQueryClient();
  const budgetId = useParams().budgetId!;
  const home = `/budgets/${budgetId}`;
  const budget = useBudget(budgetId).data;
  const allowed = useCan(budgetId, 'income.write.own');
  const [input, setInput] = useState('');
  const release = useUnsavedGuard(input.trim() !== '');
  const save = useMutation({
    mutationFn: (minor: string) => budgetsApi.putIncome(budgetId, budget!.currentMonth.start, minor),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['budgets', budgetId] });
      release();
      void navigate(home, { replace: true });
    },
  });
  if (!budget) return <Loading />;
  if (!allowed) return <Navigate to={home} replace />;
  const { minor } = readAmount(input, budget.currency);
  return (
    <FormScreen
      title={t('budgets.income.title')}
      subtitle={t('budgets.income.subtitle', { start: formatDay(budget.currentMonth.start, i18n.language), end: formatDay(budget.currentMonth.end, i18n.language) })}
      onSubmit={() => minor && !save.isPending && save.mutate(minor)}>
      <Text as="p" type="small" className="flex items-center gap-2">
        <Icon name="info" size={16} />
        {t('budgets.income.visibility')}
      </Text>
      <AmountField label={t('budgets.income.amount', { currency: budget.currency })} currency={budget.currency} value={input} onChange={setInput} placeholder={t('budgets.income.placeholder')} />
      <ErrorBanner message={save.error ? errorMessage(t, save.error) : null} />
      <Button type="submit" label={t('budgets.income.save')} disabled={!minor} loading={save.isPending} />
      <ButtonLink label={t('budgets.income.skip')} variant="link" to={home} replace />
    </FormScreen>
  );
}
