import { useQuery } from '@tanstack/react-query';
import type { GoalChangeView } from '@two-cents/shared/contracts';
import { useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator } from 'react-native';

import { errorMessage } from '@/auth/error-message';
import { ErrorBanner, FormScreen } from '@/components/form';
import { ThemedText } from '@/components/themed-text';
import { Card } from '@/components/ui';
import { formatDate, formatMinor } from '@/features/budgets/format';
import { useNames } from '@/features/dashboard/context';
import { goalsApi } from '@/features/goals/api';
import { goalMonth } from '@/features/goals/target-month';
import { useGoals } from '@/features/goals/use-goals';
import { habitsKeys } from '@/features/habits/query-keys';
import { EmptyNote } from '@/features/mascot/empty-note';

/** Who changed which goal, and how (FR-029). */
export default function GoalHistory() {
  const { t, i18n } = useTranslation();
  const { budgetId } = useLocalSearchParams<{ budgetId: string }>();
  const { nameOf } = useNames(budgetId);
  const currency = useGoals(budgetId).data?.currency ?? 'EUR';
  const { data, error } = useQuery({ queryKey: habitsKeys.goalHistory(budgetId), queryFn: () => goalsApi.history(budgetId) });

  const value = (field: string, v: string | null) =>
    v === null
      ? '–'
      : field === 'targetMinor' || field === 'startingMinor'
        ? formatMinor(v, currency, i18n.language)
        : field === 'targetDate'
          ? goalMonth(v, i18n.language)
          : v;
  const detail = ({ field, old, new: next }: GoalChangeView['changes'][number]) => {
    if (field === 'archived') return t(next === 'true' ? 'goals.history.archived' : 'goals.history.unarchived');
    if (field === 'line') return next ? t('goals.history.linked', { label: next }) : t('goals.history.unlinked', { label: old });
    return t('goals.history.change', { field: t(`goals.history.fields.${field}`), old: value(field, old), new: value(field, next) });
  };
  return (
    <FormScreen>
      {!data && !error ? <ActivityIndicator accessibilityLabel={t('common.loading')} /> : null}
      {data?.changes.length === 0 ? <EmptyNote budgetId={budgetId} text={t('goals.history.empty')} /> : null}
      {data?.changes.map((c) => (
        <Card key={c.id}>
          <ThemedText>
            {t(`goals.history.${c.action}`, {
              actor: c.actorMembershipId ? nameOf(c.actorMembershipId) : t('budgets.anonymousFormerMember'),
              goal: c.goalName,
            })}
          </ThemedText>
          {c.action === 'updated'
            ? c.changes.map((x, i) => (
                <ThemedText key={i} type="small">
                  {detail(x)}
                </ThemedText>
              ))
            : null}
          <ThemedText type="small" themeColor="textSecondary">
            {formatDate(c.createdAt, i18n.language)}
          </ThemedText>
        </Card>
      ))}
      <ErrorBanner message={error ? errorMessage(t, error) : null} />
    </FormScreen>
  );
}
