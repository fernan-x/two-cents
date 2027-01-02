import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { TemplateSummary } from '@two-cents/shared/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useParams } from 'react-router';

import { errorMessage } from '@/auth/error-message';
import { useDialogs } from '@/components/dialogs';
import { Button, ErrorBanner, FormScreen, TextField } from '@/components/form';
import { Loading } from '@/components/loading';
import { Text } from '@/components/text';
import { Card } from '@/components/ui';
import { useCan } from '@/features/budgets/use-can';
import { EmptyNote } from '@/features/mascot/empty-note';
import { planningApi } from '@/features/planning/api';
import { planningKeys } from '@/features/planning/query-keys';
import { onSubmit } from '@/lib/on-submit';

/**
 * Month templates (spec 003 US2, FR-007): saves the month given as `fromMonth`, then renames or
 * deletes any template. A month is created from one in "Nouveau mois".
 */
export default function Templates() {
  const { t } = useTranslation();
  const client = useQueryClient();
  const budgetId = useParams().budgetId!;
  const fromMonth = new URLSearchParams(useLocation().search).get('fromMonth');
  const canWrite = useCan(budgetId, 'entries.write');
  const queryKey = planningKeys.templates(budgetId);
  const templates = useQuery({ queryKey, queryFn: () => planningApi.templates(budgetId) });
  const [name, setName] = useState('');
  const refresh = () => void client.invalidateQueries({ queryKey });
  const create = useMutation({
    mutationFn: () => planningApi.createTemplate(budgetId, { name: name.trim(), fromMonthStart: fromMonth! }),
    onSuccess: () => {
      setName('');
      refresh();
    },
  });
  return (
    <FormScreen title={t('planning.templates.title')} back={`/budgets/${budgetId}/months${fromMonth ? `/${fromMonth}` : ''}`}>
      {fromMonth && canWrite ? (
        <Card>
          <form noValidate onSubmit={onSubmit(() => name.trim() && !create.isPending && create.mutate())} className="flex flex-col gap-3">
            <TextField label={t('planning.month.templateName')} value={name} onChangeText={setName} maxLength={60} autoComplete="off" />
            <ErrorBanner message={create.error ? errorMessage(t, create.error) : null} />
            <Text role="status" type="smallBold" className="empty:hidden">
              {create.data ? t('planning.month.templateSaved', { name: create.data.name }) : null}
            </Text>
            <Button type="submit" label={t('planning.month.saveTemplate')} disabled={!name.trim()} loading={create.isPending} />
          </form>
        </Card>
      ) : null}
      {templates.isPending ? <Loading /> : null}
      <ErrorBanner message={templates.error ? errorMessage(t, templates.error) : null} />
      {templates.data?.templates.length === 0 ? <EmptyNote budgetId={budgetId} text={t('planning.templates.empty')} /> : null}
      {templates.data?.templates.map((template) => (
        <TemplateCard key={template.id} budgetId={budgetId} template={template} canWrite={canWrite} onChanged={refresh} />
      ))}
    </FormScreen>
  );
}

function TemplateCard({ budgetId, template, canWrite, onChanged }: { budgetId: string; template: TemplateSummary; canWrite: boolean; onChanged: () => void }) {
  const { t } = useTranslation();
  const dialogs = useDialogs();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(template.name);
  const rename = useMutation({
    mutationFn: () => planningApi.renameTemplate(budgetId, template.id, name.trim()),
    onSuccess: () => {
      setEditing(false);
      onChanged();
    },
  });
  const remove = useMutation({ mutationFn: () => planningApi.deleteTemplate(budgetId, template.id), onSuccess: onChanged });
  const confirmDelete = async () => {
    if (await dialogs.confirm({ title: t('planning.templates.deleteConfirm', { name: template.name }), confirm: t('planning.templates.delete'), cancel: t('planning.templates.cancel'), destructive: true })) remove.mutate();
  };
  const error = rename.error ?? remove.error;
  return (
    <Card role="group" aria-label={template.name}>
      {editing ? (
        <form noValidate onSubmit={onSubmit(() => name.trim() && !rename.isPending && rename.mutate())} className="flex flex-col gap-3">
          <TextField label={t('planning.templates.renameTitle', { name: template.name })} value={name} onChangeText={setName} maxLength={60} autoFocus autoComplete="off" />
          <Button type="submit" label={t('planning.templates.save')} disabled={!name.trim()} loading={rename.isPending} />
          <Button variant="link" label={t('planning.templates.cancel')} onClick={() => setEditing(false)} />
        </form>
      ) : (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex min-w-40 flex-1 flex-col">
            <Text as="h2" className="font-semibold break-words">
              {template.name}
            </Text>
            <Text type="small" color="muted">
              {t('planning.templates.lines', { count: template.lineCount })}
            </Text>
          </div>
          {canWrite ? (
            <div className="flex gap-2">
              <Button
                variant="secondary"
                className="min-h-11"
                label={t('planning.templates.rename')}
                onClick={() => {
                  setName(template.name);
                  setEditing(true);
                }}
              />
              <Button variant="link" label={t('planning.templates.delete')} loading={remove.isPending} onClick={() => void confirmDelete()} />
            </div>
          ) : null}
        </div>
      )}
      <ErrorBanner message={error ? errorMessage(t, error) : null} />
    </Card>
  );
}
