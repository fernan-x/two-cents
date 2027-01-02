import { useMutation, useQueryClient } from '@tanstack/react-query';
import { COLLARS, type HabitsView, type Mascot } from '@two-cents/shared/contracts';
import { fluffLevel } from '@two-cents/shared/domain';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';

import { errorMessage } from '@/auth/error-message';
import { Button, ErrorBanner, FormScreen, TextField } from '@/components/form';
import { Loading } from '@/components/loading';
import { Text } from '@/components/text';
import { useBudget, useCan } from '@/features/budgets/use-can';
import { habitsApi } from '@/features/habits/api';
import { habitsKeys } from '@/features/habits/query-keys';
import { useHabits } from '@/features/habits/use-habits';
import { Dog } from '@/features/mascot/dog';
import { useDogName } from '@/features/mascot/use-mascot';
import { useIsOnline } from '@/features/planning/online';
import { useUnsavedGuard } from '@/layout/unsaved-guard';
import { cn } from '@/lib/cn';

/** Written in full: Tailwind only keeps class names it can read. */
const SWATCHES: Record<Mascot['collar'], string> = {
  red: 'bg-collar-red',
  yellow: 'bg-collar-yellow',
  green: 'bg-collar-green',
  purple: 'bg-collar-purple',
  blue: 'bg-collar-blue',
};

/** The household's dog: its name and collar, for everyone (spec 006 FR-018). */
export default function MascotPage() {
  const { t } = useTranslation();
  const budgetId = useParams().budgetId!;
  const budget = useBudget(budgetId).data;
  const { data, error } = useHabits(budgetId);
  if (data && budget) return <MascotForm budgetId={budgetId} view={data} />;
  return (
    <FormScreen title={t('mascot.edit.title')} back={`/budgets/${budgetId}`}>
      {error ? <ErrorBanner message={errorMessage(t, error)} /> : <Loading />}
    </FormScreen>
  );
}

function MascotForm({ budgetId, view }: { budgetId: string; view: HabitsView }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const client = useQueryClient();
  const online = useIsOnline();
  const canWrite = useCan(budgetId, 'entries.write');
  const [opened] = useState(view.mascot);
  const [name, setName] = useState(opened.name ?? '');
  const [collar, setCollar] = useState(opened.collar);
  const group = useId();
  const shownName = useDogName(view.mascot.name);
  const release = useUnsavedGuard(name.trim() !== (opened.name ?? '') || collar !== opened.collar);
  const home = `/budgets/${budgetId}`;
  const save = useMutation({
    mutationFn: (mascot: Mascot) => habitsApi.setMascot(budgetId, mascot),
    onSuccess: async (mascot) => {
      // A refresh that left before this change must not bring the old values back.
      await client.cancelQueries({ queryKey: habitsKeys.view(budgetId) });
      client.setQueryData<HabitsView>(habitsKeys.view(budgetId), (v) => (v ? { ...v, mascot } : v));
      release();
      toast(t('web.saved'));
      void navigate(home);
    },
  });
  return (
    <FormScreen title={t('mascot.edit.title')} back={home} onSubmit={canWrite ? () => online && !save.isPending && save.mutate({ name: name.trim() || null, collar }) : undefined}>
      <div className="self-center">
        <Dog mood="smile" fluff={fluffLevel(view.streak.current)} collar={collar} size={200} play={0} />
      </div>
      {canWrite ? (
        <>
          <TextField label={t('mascot.edit.name')} hint={t('mascot.edit.nameHint')} value={name} onChangeText={setName} maxLength={20} autoComplete="off" autoCorrect="off" />
          <fieldset>
            <legend className="mb-2 text-sm/5 font-bold">{t('mascot.edit.collar')}</legend>
            <div className="flex flex-wrap gap-2">
              {COLLARS.map((c) => (
                <label
                  key={c}
                  className={cn(
                    'flex min-h-11 cursor-pointer items-center gap-2 rounded-full border-2 px-4 has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary-text',
                    c === collar && 'border-primary',
                  )}>
                  <input type="radio" name={group} value={c} checked={c === collar} onChange={() => setCollar(c)} className="sr-only" />
                  <span aria-hidden className={cn('size-5 rounded-full', SWATCHES[c])} />
                  <Text type={c === collar ? 'smallBold' : 'small'}>{t(`mascot.edit.collars.${c}`)}</Text>
                </label>
              ))}
            </div>
          </fieldset>
          <ErrorBanner message={save.error ? errorMessage(t, save.error) : null} />
          <Button type="submit" label={t('mascot.edit.save')} disabled={!online} loading={save.isPending} />
        </>
      ) : (
        <Text className="text-center">{shownName}</Text>
      )}
    </FormScreen>
  );
}
