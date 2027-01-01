import { useTranslation } from 'react-i18next';

import { errorMessage } from '@/auth/error-message';
import { Button, ErrorBanner } from '@/components/form';
import { Icon } from '@/components/icon';
import { Text } from '@/components/text';
import { Card } from '@/components/ui';

import { planningApi } from './api';
import { useMonthMutation } from './use-month';

/** One press confirms every income taken from the previous month (US2, FR-006). */
export function ConfirmIncomes({ budgetId, monthStart }: { budgetId: string; monthStart: string }) {
  const { t } = useTranslation();
  const confirm = useMonthMutation(budgetId, monthStart, () => planningApi.confirmIncomes(budgetId, monthStart));
  return (
    <Card role="group" aria-label={t('planning.month.confirmIncomesBanner')}>
      <span className="flex items-center gap-2">
        <Icon name="info" size={16} className="text-primary" />
        <Text type="smallBold">{t('planning.month.confirmIncomesBanner')}</Text>
      </span>
      <ErrorBanner message={confirm.error ? errorMessage(t, confirm.error) : null} />
      <Button label={t('planning.month.confirmIncomes')} loading={confirm.isPending} onClick={() => confirm.mutate()} className="desktop:self-start" />
    </Card>
  );
}
