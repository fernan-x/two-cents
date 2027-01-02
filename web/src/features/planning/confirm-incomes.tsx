import { useTranslation } from 'react-i18next';

import { errorMessage } from '@/auth/error-message';
import { Button, ErrorBanner } from '@/components/form';
import { Icon } from '@/components/icon';
import { Text } from '@/components/text';
import { Card } from '@/components/ui';

import { planningApi } from './api';
import { useMonthMutation } from './use-month';

/** One press confirms every income of one person taken from the previous month (US2, FR-006). */
export function ConfirmIncomes({ budgetId, monthStart, membershipId, name }: { budgetId: string; monthStart: string; membershipId: string; /** Theirs, when it is not me. */ name: string | null }) {
  const { t } = useTranslation();
  const confirm = useMonthMutation(budgetId, monthStart, () => planningApi.confirmIncomes(budgetId, monthStart, membershipId));
  const text = name ? t('planning.month.confirmIncomesBannerFor', { name }) : t('planning.month.confirmIncomesBanner');
  return (
    <Card role="group" aria-label={text}>
      <span className="flex items-center gap-2">
        <Icon name="info" size={16} className="text-primary" />
        <Text type="smallBold">{text}</Text>
      </span>
      <ErrorBanner message={confirm.error ? errorMessage(t, confirm.error) : null} />
      <Button label={name ? t('planning.month.confirmIncomesFor', { name }) : t('planning.month.confirmIncomes')} loading={confirm.isPending} onClick={() => confirm.mutate()} className="desktop:self-start" />
    </Card>
  );
}
