import type { GoalsView, GoalView } from '@two-cents/shared/contracts';
import { localDateIn } from '@two-cents/shared/domain';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useParams, useSearchParams } from 'react-router';
import { toast } from 'sonner';

import { ApiError } from '@/auth/api-client';
import { errorMessage } from '@/auth/error-message';
import { useDialogs } from '@/components/dialogs';
import { Button, ErrorBanner, TextField } from '@/components/form';
import { Loading } from '@/components/loading';
import { Text } from '@/components/text';
import { SwitchRow } from '@/components/ui/switch';
import { useBudget, useCan } from '@/features/budgets/use-can';
import { useClose } from '@/features/dashboard/panel';
import { goalsApi } from '@/features/goals/api';
import { goalMonth, shiftMonth } from '@/features/goals/target-month';
import { useGoalMutation, useGoals } from '@/features/goals/use-goals';
import { AmountField, amountInputText, readAmount } from '@/features/planning/amount-field';
import { useIsOnline } from '@/features/planning/online';
import { ResponsivePanel } from '@/layout/responsive-panel';
import { useUnsavedGuard } from '@/layout/unsaved-guard';
import { onSubmit } from '@/lib/on-submit';

/** Create or change a goal (spec 006 FR-029, FR-030). */
export default function EditGoal() {
  const { t } = useTranslation();
  const budgetId = useParams().budgetId!;
  const goalId = useSearchParams()[0].get('goalId');
  const root = `/budgets/${budgetId}/goals`;
  const close = useClose(root);
  const budget = useBudget(budgetId).data;
  const canWrite = useCan(budgetId, 'entries.write');
  const { data, error } = useGoals(budgetId);
  const goal = data?.goals.find((g) => g.id === goalId);
  // As it was when opened: deleted or archived meanwhile, what is typed stays.
  const [opened, setOpened] = useState<{ goalId: string | null; view: GoalsView; goal: GoalView | undefined } | null>(null);
  if (data && (goal || !goalId) && opened?.goalId !== goalId) setOpened({ goalId, view: data, goal });
  if (budget && !canWrite) return <Navigate to={root} replace />;
  const form = opened?.goalId === goalId ? opened : null;
  return (
    <ResponsivePanel open onClose={close} title={t(goalId ? 'goals.edit' : 'goals.create')}>
      {form && budget ? (
        <GoalForm key={goalId} budgetId={budgetId} timeZone={budget.timeZone} view={data ?? form.view} start={form.goal} close={close} />
      ) : data ? (
        <Text>{t('goals.gone')}</Text>
      ) : error ? (
        <ErrorBanner message={errorMessage(t, error)} />
      ) : (
        <Loading />
      )}
    </ResponsivePanel>
  );
}

function GoalForm({ budgetId, timeZone, view, start, close }: { budgetId: string; timeZone: string; view: GoalsView; /** What the form started from: a refresh must not turn someone else's change into mine. */ start: GoalView | undefined; close: () => void }) {
  const { t, i18n } = useTranslation();
  const dialogs = useDialogs();
  const online = useIsOnline();
  const change = useGoalMutation(budgetId);
  const amountText = (minor?: string) => (minor && minor !== '0' ? amountInputText(minor, i18n.language) : '');
  const [name, setName] = useState(start?.name ?? '');
  const [target, setTarget] = useState(amountText(start?.targetMinor));
  const [starting, setStarting] = useState(amountText(start?.startingMinor));
  const [date, setDate] = useState(start?.targetDate ?? null);
  const [linked, setLinked] = useState<string[]>(start?.lineSeriesIds ?? []);
  const values = JSON.stringify([name, target, starting, date, [...linked].sort()]);
  const [opened] = useState(values);
  const release = useUnsavedGuard(values !== opened);

  const { currency } = view;
  const targetMinor = readAmount(target, currency).minor;
  const startingRead = readAmount(starting, currency);
  const valid = name.trim() !== '' && targetMinor !== null && targetMinor !== '0' && startingRead.error === null;
  const run = (work: () => Promise<GoalsView>) =>
    change.mutate(work, {
      onSuccess: () => {
        release();
        toast(t('web.saved'));
        close();
      },
    });
  const save = () => {
    if (!valid || !online || change.isPending) return;
    const body = { name: name.trim(), targetMinor, targetDate: date, startingMinor: startingRead.minor ?? '0' };
    const before = start?.lineSeriesIds ?? [];
    const same = before.length === linked.length && before.every((id) => linked.includes(id));
    const lines = same ? {} : { lineSeriesIds: linked };
    run(() => (start ? goalsApi.update(budgetId, start.id, { ...body, ...lines, expectedVersion: start.version }) : goalsApi.create(budgetId, { ...body, ...lines })));
  };
  const remove = async () => {
    const yes = await dialogs.confirm({ title: t('goals.deleteTitle', { goal: start!.name }), body: t('goals.deleteBody'), confirm: t('goals.delete'), cancel: t('goals.cancel'), destructive: true });
    if (yes) run(() => goalsApi.remove(budgetId, start!.id, start!.version));
  };
  const thisMonth = shiftMonth(localDateIn(new Date(), timeZone), 0);
  const stale = change.error instanceof ApiError && change.error.code === 'STALE_STATE';
  return (
    <form noValidate onSubmit={onSubmit(save)} className="flex flex-col gap-4">
      <TextField label={t('goals.name')} value={name} onChangeText={setName} maxLength={60} placeholder={t('goals.namePlaceholder')} autoComplete="off" />
      <AmountField label={t('goals.target')} currency={currency} value={target} onChange={setTarget} />
      <AmountField label={t('goals.starting')} currency={currency} value={starting} onChange={setStarting} hint={t('goals.startingHint')} />
      <SwitchRow label={t('goals.withDate')} checked={date !== null} onChange={(on) => setDate(on ? shiftMonth(thisMonth, 12) : null)} />
      {date ? (
        <div className="flex items-center justify-between gap-2">
          <Button variant="link" label={t('goals.earlier')} disabled={date <= thisMonth} onClick={() => setDate(shiftMonth(date, -1))} />
          <Text role="status" className="text-center">
            {goalMonth(date, i18n.language)}
          </Text>
          <Button variant="link" label={t('goals.later')} onClick={() => setDate(shiftMonth(date, 1))} />
        </div>
      ) : null}
      <div>
        <Text as="h3" type="smallBold">
          {t('goals.lines')}
        </Text>
        <Text as="p" type="small" color="muted">
          {t(view.lines.length > 0 ? 'goals.linesHint' : 'goals.noLines')}
        </Text>
      </div>
      {view.lines.map((line) => {
        const other = view.goals.find((g) => g.id === line.goalId && g.id !== start?.id);
        return (
          <SwitchRow
            key={line.seriesId}
            label={line.label}
            hint={other ? t('goals.linkedTo', { goal: other.name }) : line.editable ? undefined : t('goals.notMine')}
            checked={linked.includes(line.seriesId)}
            disabled={!!other || !line.editable}
            onChange={(on) => setLinked((ids) => (on ? [...ids, line.seriesId] : ids.filter((id) => id !== line.seriesId)))}
          />
        );
      })}
      <ErrorBanner message={change.error ? (stale ? t('goals.stale') : errorMessage(t, change.error)) : null} />
      <Button type="submit" label={t('goals.save')} disabled={!valid || !online} loading={change.isPending} />
      {start ? (
        <>
          <Button
            variant="secondary"
            label={t(start.archived ? 'goals.unarchive' : 'goals.archive')}
            disabled={!online || change.isPending}
            onClick={() => run(() => goalsApi.update(budgetId, start.id, { archived: !start.archived, expectedVersion: start.version }))}
          />
          <Button variant="danger" label={t('goals.delete')} disabled={!online || change.isPending} onClick={() => void remove()} />
        </>
      ) : null}
    </form>
  );
}
