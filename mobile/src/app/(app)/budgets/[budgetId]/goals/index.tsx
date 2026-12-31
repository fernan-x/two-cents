import { type Href, useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator } from 'react-native';

import { errorMessage } from '@/auth/error-message';
import { Button, ErrorBanner, FormScreen } from '@/components/form';
import { Card, SectionHeader } from '@/components/ui';
import { useCan } from '@/features/budgets/use-can';
import { GoalRow } from '@/features/goals/goal-row';
import { useGoals } from '@/features/goals/use-goals';
import { EmptyNote } from '@/features/mascot/empty-note';

/** Shared savings goals (US5). */
export default function Goals() {
  const { t } = useTranslation();
  const router = useRouter();
  const { budgetId } = useLocalSearchParams<{ budgetId: string }>();
  const canWrite = useCan(budgetId, 'entries.write');
  const { data, error } = useGoals(budgetId);
  const go = (path: string) => router.push(`/budgets/${budgetId}/goals${path}` as Href);
  if (!data)
    return (
      <FormScreen>
        {error ? <ErrorBanner message={errorMessage(t, error)} /> : <ActivityIndicator accessibilityLabel={t('common.loading')} />}
      </FormScreen>
    );
  const rows = (archived: boolean) =>
    data.goals
      .filter((g) => g.archived === archived)
      .map((g) => (
        <Card key={g.id}>
          <GoalRow goal={g} currency={data.currency} onPress={canWrite ? () => go(`/edit?goalId=${g.id}`) : undefined} />
        </Card>
      ));
  const archived = rows(true);
  return (
    <FormScreen>
      {data.goals.length === 0 ? <EmptyNote budgetId={budgetId} text={t('goals.empty')} /> : null}
      {rows(false)}
      {canWrite ? <Button label={t('goals.create')} onPress={() => go('/edit')} /> : null}
      {archived.length > 0 ? (
        <>
          <SectionHeader title={t('goals.archived')} />
          {archived}
        </>
      ) : null}
      <Button variant="link" label={t('goals.history.title')} onPress={() => go('/history')} />
    </FormScreen>
  );
}
