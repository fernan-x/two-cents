import { useTranslation } from 'react-i18next';

import { ButtonLink } from '@/components/form';
import { Text } from '@/components/text';
import { Card, IconBubble } from '@/components/ui';
import { useCan } from '@/features/budgets/use-can';
import { monthTitle } from '@/features/planning/month-label';
import { StateBadge } from '@/features/tracking/tracking-cards';

import { useHabits } from './use-habits';

/** Proposes the review until the month is closed (spec 006 FR-012). */
export function ReviewInvite({ budgetId }: { budgetId: string }) {
  const { t, i18n } = useTranslation();
  const canClose = useCan(budgetId, 'months.close');
  const review = useHabits(budgetId).data?.review;
  if (!review || !canClose) return null;
  return (
    <Card>
      <div className="flex items-center gap-3">
        <IconBubble icon="calendar" />
        <Text className="min-w-0 flex-1">{t('habits.review.invite')}</Text>
      </div>
      <ButtonLink label={t('habits.review.start', { month: monthTitle({ start: review.monthStart, end: review.monthEnd }, i18n.language) })} to={`/budgets/${budgetId}/months/${review.monthStart}/review`} />
    </Card>
  );
}

/** The badge of a month closed together (spec 006 FR-017). Its absence is never mentioned. */
export function ReviewBadge({ budgetId, monthStart }: { budgetId: string; monthStart: string }) {
  const { t } = useTranslation();
  const { data } = useHabits(budgetId);
  if (!data?.preferences.badges || !data.reviewedMonths.includes(monthStart)) return null;
  return <StateBadge icon="trophy" tone="primary" label={t('habits.review.badge')} />;
}
