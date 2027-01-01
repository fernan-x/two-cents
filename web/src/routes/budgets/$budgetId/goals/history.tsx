import { useQuery } from '@tanstack/react-query';
import type { GoalChangeView } from '@two-cents/shared/contracts';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';

import { errorMessage } from '@/auth/error-message';
import { ErrorBanner, FormScreen } from '@/components/form';
import { Loading } from '@/components/loading';
import { Text } from '@/components/text';
import { Card } from '@/features/budgets/components';
import { formatDate, formatMinor } from '@/features/budgets/format';
import { useNames } from '@/features/dashboard/context';
import { goalsApi } from '@/features/goals/api';
import { goalMonth } from '@/features/goals/target-month';
import { useGoals } from '@/features/goals/use-goals';
import { habitsKeys } from '@/features/habits/query-keys';
import { EmptyNote } from '@/features/mascot/empty-note';

/** Who changed which goal, and how (spec 006 FR-029). */
export default function GoalHistory() {
  const { t, i18n } = useTranslation();
  const budgetId = useParams().budgetId!;
  const { nameOf } = useNames(budgetId);
  const currency = useGoals(budgetId).data?.currency ?? 'EUR';
  const { data, error } = useQuery({ queryKey: habitsKeys.goalHistory(budgetId), queryFn: () => goalsApi.history(budgetId) });

  const value = (field: string, v: string | null) => {
    if (v === null) return '–';
    if (field === 'targetMinor' || field === 'startingMinor') return formatMinor(v, currency, i18n.language);
    return field === 'targetDate' ? goalMonth(v, i18n.language) : v;
  };
  const detail = ({ field, old, new: next }: GoalChangeView['changes'][number]) => {
    if (field === 'archived') return t(next === 'true' ? 'goals.history.archived' : 'goals.history.unarchived');
    if (field === 'line') return next ? t('goals.history.linked', { label: next }) : t('goals.history.unlinked', { label: old });
    return t('goals.history.change', { field: t(`goals.history.fields.${field}`), old: value(field, old), new: value(field, next) });
  };
  return (
    <FormScreen title={t('goals.history.title')} back={`/budgets/${budgetId}/goals`}>
      {!data && !error ? <Loading /> : null}
      {data?.changes.length === 0 ? <EmptyNote budgetId={budgetId} text={t('goals.history.empty')} /> : null}
      <ul className="flex flex-col gap-3 empty:hidden">
        {data?.changes.map((c) => (
          <li key={c.id}>
            <Card>
              <Text className="break-words">
                {t(`goals.history.${c.action}`, { actor: c.actorMembershipId ? nameOf(c.actorMembershipId) : t('budgets.anonymousFormerMember'), goal: c.goalName })}
              </Text>
              {c.action === 'updated'
                ? c.changes.map((x, i) => (
                    <Text key={i} type="small" className="break-words">
                      {detail(x)}
                    </Text>
                  ))
                : null}
              <Text type="small" color="muted">
                {formatDate(c.createdAt, i18n.language)}
              </Text>
            </Card>
          </li>
        ))}
      </ul>
      <ErrorBanner message={error ? errorMessage(t, error) : null} />
    </FormScreen>
  );
}
