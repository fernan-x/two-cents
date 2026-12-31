import type { GoalsView, GoalView } from '@two-cents/shared/contracts';
import { localDateIn } from '@two-cents/shared/domain';
import * as Haptics from 'expo-haptics';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Alert, StyleSheet, Switch, View } from 'react-native';

import { ApiError } from '@/auth/api-client';
import { errorMessage } from '@/auth/error-message';
import { Button, ErrorBanner, FormScreen, TextField } from '@/components/form';
import { ThemedText } from '@/components/themed-text';
import { MinTouchTarget, Spacing } from '@/constants/theme';
import { useBudget } from '@/features/budgets/use-can';
import { goalsApi } from '@/features/goals/api';
import { goalMonth, shiftMonth } from '@/features/goals/target-month';
import { useGoalMutation, useGoals } from '@/features/goals/use-goals';
import { AmountField, amountInputText, readAmount } from '@/features/planning/amount-field';
import { useIsOnline } from '@/features/planning/online';
import { useTheme } from '@/hooks/use-theme';

/** Create or change a goal (FR-029, FR-030). */
export default function EditGoal() {
  const { t } = useTranslation();
  const { budgetId, goalId } = useLocalSearchParams<{ budgetId: string; goalId?: string }>();
  const { data, error } = useGoals(budgetId);
  const goal = data?.goals.find((g) => g.id === goalId);
  if (data && (goal || !goalId)) return <GoalForm key={goalId} budgetId={budgetId} view={data} goal={goal} />;
  return (
    <FormScreen>
      {data ? (
        <ThemedText>{t('goals.gone')}</ThemedText>
      ) : error ? (
        <ErrorBanner message={errorMessage(t, error)} />
      ) : (
        <ActivityIndicator accessibilityLabel={t('common.loading')} />
      )}
    </FormScreen>
  );
}

function GoalForm({ budgetId, view, goal }: { budgetId: string; view: GoalsView; goal: GoalView | undefined }) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const online = useIsOnline();
  const timeZone = useBudget(budgetId).data?.timeZone ?? 'Europe/Paris';
  const change = useGoalMutation(budgetId);
  // What the form started from: a poll must not turn someone else's change into mine.
  const [start] = useState(goal);
  const amountText = (minor?: string) => (minor && minor !== '0' ? amountInputText(minor, i18n.language) : '');
  const [name, setName] = useState(start?.name ?? '');
  const [target, setTarget] = useState(amountText(start?.targetMinor));
  const [starting, setStarting] = useState(amountText(start?.startingMinor));
  const [date, setDate] = useState(start?.targetDate ?? null);
  const [linked, setLinked] = useState<string[]>(start?.lineSeriesIds ?? []);

  const { currency } = view;
  const targetMinor = readAmount(target, currency).minor;
  const startingRead = readAmount(starting, currency);
  const valid = name.trim() !== '' && targetMinor !== null && targetMinor !== '0' && startingRead.error === null;
  const run = (work: () => Promise<GoalsView>) =>
    change.mutate(work, {
      onSuccess: () => {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        router.back();
      },
    });
  const save = () => {
    const body = { name: name.trim(), targetMinor: targetMinor!, targetDate: date, startingMinor: startingRead.minor ?? '0' };
    const before = start?.lineSeriesIds ?? [];
    const same = before.length === linked.length && before.every((id) => linked.includes(id));
    const lines = same ? {} : { lineSeriesIds: linked };
    run(() => (start ? goalsApi.update(budgetId, start.id, { ...body, ...lines, expectedVersion: start.version }) : goalsApi.create(budgetId, { ...body, ...lines })));
  };
  const confirmDelete = () =>
    Alert.alert(t('goals.deleteTitle', { goal: start!.name }), t('goals.deleteBody'), [
      { text: t('goals.cancel'), style: 'cancel' },
      { text: t('goals.delete'), style: 'destructive', onPress: () => run(() => goalsApi.remove(budgetId, start!.id, start!.version)) },
    ]);
  const thisMonth = shiftMonth(localDateIn(new Date(), timeZone), 0);
  const stale = change.error instanceof ApiError && change.error.code === 'STALE_STATE';

  return (
    <FormScreen>
      <Stack.Screen options={{ title: t(start ? 'goals.edit' : 'goals.create') }} />
      <TextField label={t('goals.name')} value={name} onChangeText={setName} maxLength={60} placeholder={t('goals.namePlaceholder')} />
      <AmountField label={t('goals.target')} currency={currency} value={target} onChange={setTarget} />
      <AmountField label={t('goals.starting')} currency={currency} value={starting} onChange={setStarting} hint={t('goals.startingHint')} />

      <View style={styles.row}>
        <ThemedText style={styles.flex}>{t('goals.withDate')}</ThemedText>
        <Switch
          accessibilityLabel={t('goals.withDate')}
          value={date !== null}
          onValueChange={(on) => setDate(on ? shiftMonth(thisMonth, 12) : null)}
          trackColor={{ true: theme.primary, false: theme.track }}
        />
      </View>
      {date ? (
        <View style={styles.row}>
          <Button variant="link" label={t('goals.earlier')} disabled={date <= thisMonth} onPress={() => setDate(shiftMonth(date, -1))} />
          <ThemedText style={styles.month} accessibilityLiveRegion="polite">
            {goalMonth(date, i18n.language)}
          </ThemedText>
          <Button variant="link" label={t('goals.later')} onPress={() => setDate(shiftMonth(date, 1))} />
        </View>
      ) : null}

      <View>
        <ThemedText type="smallBold" accessibilityRole="header">
          {t('goals.lines')}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {t(view.lines.length > 0 ? 'goals.linesHint' : 'goals.noLines')}
        </ThemedText>
      </View>
      {view.lines.map((line) => {
        const other = view.goals.find((g) => g.id === line.goalId && g.id !== start?.id);
        return (
          <View key={line.seriesId} style={styles.row}>
            <View style={styles.flex}>
              <ThemedText>{line.label}</ThemedText>
              {other || !line.editable ? (
                <ThemedText type="small" themeColor="textSecondary">
                  {other ? t('goals.linkedTo', { goal: other.name }) : t('goals.notMine')}
                </ThemedText>
              ) : null}
            </View>
            <Switch
              accessibilityLabel={line.label}
              value={linked.includes(line.seriesId)}
              disabled={!!other || !line.editable}
              onValueChange={(on) => setLinked((ids) => (on ? [...ids, line.seriesId] : ids.filter((id) => id !== line.seriesId)))}
              trackColor={{ true: theme.primary, false: theme.track }}
            />
          </View>
        );
      })}

      <ErrorBanner message={change.error ? (stale ? t('goals.stale') : errorMessage(t, change.error)) : null} />
      <Button label={t('goals.save')} disabled={!valid || !online} loading={change.isPending} onPress={save} />
      {start ? (
        <>
          <Button
            variant="secondary"
            label={t(start.archived ? 'goals.unarchive' : 'goals.archive')}
            disabled={!online || change.isPending}
            onPress={() => run(() => goalsApi.update(budgetId, start.id, { archived: !start.archived, expectedVersion: start.version }))}
          />
          <Button variant="danger" label={t('goals.delete')} disabled={!online || change.isPending} onPress={confirmDelete} />
        </>
      ) : null}
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, minHeight: MinTouchTarget },
  month: { flex: 1, textAlign: 'center' },
});
