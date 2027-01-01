import { useQueryClient } from '@tanstack/react-query';
import { budgetMonthFor, localDateIn } from '@two-cents/shared/domain';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

import { accountApi } from '@/auth/account-api';
import { useAuth } from '@/auth/auth-store';
import { errorMessage } from '@/auth/error-message';
import { Button, ErrorBanner, FormScreen, TextField } from '@/components/form';
import { Text } from '@/components/text';
import { budgetsApi } from '@/features/budgets/api';
import { DayStepper } from '@/features/budgets/components';
import { formatDay } from '@/features/budgets/format';
import { budgetKeys } from '@/features/budgets/query-keys';
import { useUnsavedGuard } from '@/layout/unsaved-guard';

const browserTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Paris';

/** Name, currency (the profile's by default), month start day (1st by default). */
export default function NewBudget() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const auth = useAuth();
  const [name, setName] = useState('');
  const [currency, setCurrency] = useState(auth.me?.currency ?? 'EUR');
  const [startDay, setStartDay] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const timeZone = browserTimeZone();
  const month = budgetMonthFor(localDateIn(new Date(), timeZone), [{ effectiveFrom: '2000-01-01', startDay }]);
  const trimmed = name.trim();
  const canSubmit = trimmed.length > 0 && [...trimmed].length <= 60 && /^[A-Z]{3}$/.test(currency) && !submitting;

  const release = useUnsavedGuard(name !== '');

  async function submit() {
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    try {
      const budget = await budgetsApi.create({ name: trimmed, currency, monthStartDay: startDay, timeZone });
      queryClient.setQueryData(budgetKeys.detail(budget.id), budget);
      await queryClient.invalidateQueries({ queryKey: budgetKeys.mine });
      auth.setMe(await accountApi.me());
      release();
      void navigate(`/budgets/${budget.id}`, { replace: true });
    } catch (e) {
      setError(e);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <FormScreen title={t('budgets.new.title')} back="/" onSubmit={() => void submit()}>
      <TextField label={t('budgets.new.name')} value={name} onChangeText={setName} placeholder={t('budgets.new.namePlaceholder')} maxLength={60} autoFocus autoComplete="off" />
      <TextField label={t('budgets.new.currency')} value={currency} onChangeText={(v) => setCurrency(v.toUpperCase())} autoCapitalize="characters" autoCorrect="off" autoComplete="off" maxLength={3} />
      <DayStepper label={t('budgets.new.startDay')} value={startDay} onChange={setStartDay} />
      <Text as="p" type="small" color="muted">
        {t('budgets.new.startDayHint')}
      </Text>
      <Text as="p" type="small" aria-live="polite">
        {t('budgets.monthPreview', { start: formatDay(month.start, i18n.language), end: formatDay(month.end, i18n.language) })}
      </Text>
      <ErrorBanner message={error ? errorMessage(t, error) : null} />
      <Button type="submit" label={t('budgets.new.submit')} disabled={!canSubmit} loading={submitting} />
    </FormScreen>
  );
}
