import { useTranslation } from 'react-i18next';

import { ButtonLink } from '@/components/form';
import { Card, SectionHeader } from '@/components/ui';
import { useDash } from '@/features/dashboard/context';

import { GoalRow } from './goal-row';
import { useGoals } from './use-goals';

/** The household's jars, under the month's savings (spec 006 FR-031). */
export function GoalsSection() {
  const { t } = useTranslation();
  const { budgetId, who, canWrite } = useDash();
  const { data } = useGoals(budgetId);
  if (!data || who !== null) return null;
  const root = `/budgets/${budgetId}/goals`;
  const goals = data.goals.filter((g) => !g.archived);
  if (goals.length === 0) return canWrite ? <ButtonLink variant="link" label={t('goals.first')} to={`${root}/edit`} /> : null;
  return (
    <section className="flex flex-col gap-2">
      <SectionHeader title={t('goals.title')} action={t('goals.all')} actionLabel={`${t('goals.title')}, ${t('goals.all')}`} to={root} />
      <Card>
        {goals.map((g) => (
          <GoalRow key={g.id} goal={g} currency={data.currency} />
        ))}
      </Card>
    </section>
  );
}
