import { useTranslation } from 'react-i18next';

import { Button } from '@/components/form';
import { Card, SectionHeader } from '@/components/ui';
import { useDash } from '@/features/dashboard/context';

import { GoalRow } from './goal-row';
import { useGoals } from './use-goals';

/** The household's jars, under the month's savings (FR-031). */
export function GoalsSection() {
  const { t } = useTranslation();
  const { budgetId, who, canWrite, open } = useDash();
  const { data } = useGoals(budgetId);
  if (!data || who !== null) return null;
  const goals = data.goals.filter((g) => !g.archived);
  if (goals.length === 0) return canWrite ? <Button variant="link" label={t('goals.first')} onPress={() => open('/goals/edit')} /> : null;
  return (
    <>
      <SectionHeader title={t('goals.title')} action={t('goals.all')} onAction={() => open('/goals')} />
      <Card>
        {goals.map((g) => (
          <GoalRow key={g.id} goal={g} currency={data.currency} />
        ))}
      </Card>
    </>
  );
}
