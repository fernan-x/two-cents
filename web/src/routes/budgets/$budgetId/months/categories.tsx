import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Category } from '@two-cents/shared/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';

import { errorMessage } from '@/auth/error-message';
import { useDialogs } from '@/components/dialogs';
import { Button, ErrorBanner, FormScreen, TextField } from '@/components/form';
import { Icon, type IconName } from '@/components/icon';
import { Loading } from '@/components/loading';
import { Text } from '@/components/text';
import { Card } from '@/components/ui';
import { useCan } from '@/features/budgets/use-can';
import { planningApi } from '@/features/planning/api';
import { planningKeys } from '@/features/planning/query-keys';
import { onSubmit } from '@/lib/on-submit';

/** The budget's categories (spec 003 US3, FR-014). The default ones are translated until renamed. */
export default function Categories() {
  const { t } = useTranslation();
  const dialogs = useDialogs();
  const client = useQueryClient();
  const budgetId = useParams().budgetId!;
  const canWrite = useCan(budgetId, 'entries.write');
  const queryKey = planningKeys.categories(budgetId);
  const categories = useQuery({ queryKey, queryFn: () => planningApi.categories(budgetId) });
  const [name, setName] = useState('');
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  // One at a time, and asked again even after a failure half-way.
  const change = useMutation({ mutationFn: (write: () => Promise<unknown>) => write(), onSettled: () => client.invalidateQueries({ queryKey }) });

  const list = [...(categories.data?.categories ?? [])].sort((a, b) => a.position - b.position);
  const label = (c: Category) => c.name ?? (c.systemKey ? t(`planning.categories.${c.systemKey}`) : '');
  const move = (i: number, delta: -1 | 1) => {
    const [a, b] = [list[i]!, list[i + delta]!];
    change.mutate(async () => {
      await planningApi.updateCategory(budgetId, a.id, { position: b.position });
      await planningApi.updateCategory(budgetId, b.id, { position: a.position });
    });
  };
  const remove = async (c: Category) => {
    const confirmed = await dialogs.confirm({ title: t('planning.categoriesScreen.deleteConfirm', { name: label(c) }), confirm: t('planning.categoriesScreen.delete'), cancel: t('planning.categoriesScreen.cancel'), destructive: true });
    if (confirmed) change.mutate(() => planningApi.deleteCategory(budgetId, c.id));
  };
  const error = change.error ?? categories.error;
  return (
    <FormScreen title={t('planning.categoriesScreen.title')} back={`/budgets/${budgetId}/months`}>
      {categories.isPending ? <Loading /> : null}
      <ErrorBanner message={error ? errorMessage(t, error) : null} />
      {list.length ? (
        <Card className="py-2">
          <ul>
            {list.map((c, i) => (
              <li key={c.id} className="border-t first:border-t-0">
                {editing?.id === c.id ? (
                  <form
                    noValidate
                    className="flex flex-col gap-2 py-2"
                    onSubmit={onSubmit(() => {
                      const next = editing.name.trim();
                      if (!next || change.isPending) return;
                      change.mutate(() => planningApi.updateCategory(budgetId, c.id, { name: next }), { onSuccess: () => setEditing(null) });
                    })}>
                    <TextField label={t('planning.categoriesScreen.name')} value={editing.name} onChangeText={(next) => setEditing({ id: c.id, name: next })} maxLength={40} autoFocus autoComplete="off" />
                    <Button type="submit" label={t('planning.categoriesScreen.save')} disabled={!editing.name.trim()} loading={change.isPending} />
                    <Button variant="link" label={t('planning.categoriesScreen.cancel')} onClick={() => setEditing(null)} />
                  </form>
                ) : (
                  <div className="flex min-h-11 flex-wrap items-center">
                    <Text type="row" className="min-w-20 flex-1 break-words">
                      {label(c)}
                    </Text>
                    {canWrite ? (
                      <span className="flex flex-wrap">
                        <IconButton icon="chevU" label={t('planning.categoriesScreen.moveUp', { name: label(c) })} disabled={i === 0 || change.isPending} onClick={() => move(i, -1)} />
                        <IconButton icon="chevD" label={t('planning.categoriesScreen.moveDown', { name: label(c) })} disabled={i === list.length - 1 || change.isPending} onClick={() => move(i, 1)} />
                        <IconButton icon="edit" label={`${t('planning.categoriesScreen.rename')} ${label(c)}`} onClick={() => setEditing({ id: c.id, name: label(c) })} />
                        <IconButton icon="trash" label={`${t('planning.categoriesScreen.delete')} ${label(c)}`} onClick={() => void remove(c)} />
                      </span>
                    ) : null}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
      {canWrite ? (
        <Card>
          <form noValidate className="flex flex-col gap-3" onSubmit={onSubmit(() => name.trim() && !change.isPending && change.mutate(() => planningApi.createCategory(budgetId, { name: name.trim() }), { onSuccess: () => setName('') }))}>
            <TextField label={t('planning.categoriesScreen.name')} value={name} onChangeText={setName} maxLength={40} autoComplete="off" />
            <Button type="submit" label={t('planning.categoriesScreen.add')} disabled={!name.trim() || change.isPending} />
          </form>
        </Card>
      ) : null}
    </FormScreen>
  );
}

function IconButton({ icon, label, disabled, onClick }: { icon: IconName; label: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick} className="flex size-11 shrink-0 items-center justify-center rounded-md text-primary hover:bg-background-selected disabled:opacity-30">
      <Icon name={icon} size={18} />
    </button>
  );
}
