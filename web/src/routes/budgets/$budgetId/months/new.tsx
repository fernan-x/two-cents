import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { CreateMonthRequest } from '@two-cents/shared/contracts';
import { addDays } from '@two-cents/shared/domain';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router';

import { ApiError } from '@/auth/api-client';
import { errorMessage } from '@/auth/error-message';
import { Button, ButtonLink, ErrorBanner } from '@/components/form';
import { Text } from '@/components/text';
import { SwitchRow } from '@/components/ui/switch';
import { Choices } from '@/features/budgets/components';
import { useBudget, useCan } from '@/features/budgets/use-can';
import { useClose } from '@/features/dashboard/panel';
import { dashboardKeys } from '@/features/dashboard/query-keys';
import { planningApi } from '@/features/planning/api';
import { monthTitle } from '@/features/planning/month-label';
import { planningKeys } from '@/features/planning/query-keys';
import { ResponsivePanel } from '@/layout/responsive-panel';
import { onSubmit } from '@/lib/on-submit';

type SourceKind = 'previous' | 'month' | 'template' | 'scratch';
const dayOf = (value: string | null) => (value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null);

/**
 * Create a month (US2, US7, FR-004): for the current or next period (or a given one), from the
 * previous month (default), a past month used as a basis (optionally with its one-off lines), a
 * template, or scratch.
 */
export default function NewMonth() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const client = useQueryClient();
  const budgetId = useParams().budgetId!;
  const [params] = useSearchParams();
  const asked = dayOf(params.get('period'));
  const from = dayOf(params.get('from'));
  const months = `/budgets/${budgetId}/months`;
  const close = useClose(months);
  const budget = useBudget(budgetId);
  const canCreate = useCan(budgetId, 'months.create');
  const templates = useQuery({ queryKey: planningKeys.templates(budgetId), queryFn: () => planningApi.templates(budgetId) });
  const list = templates.data?.templates;

  const current = budget.data?.currentMonth;
  const periods = [...new Set([asked, current?.start, current && addDays(current.end, 1)].filter((p): p is string => !!p))];
  const [period, setPeriod] = useState<string | null>(asked);
  const [source, setSource] = useState<SourceKind>(from ? 'month' : params.get('source') === 'scratch' ? 'scratch' : 'previous');
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [includeOneOff, setIncludeOneOff] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const chosen = period ?? periods[0] ?? null;

  // A period's label without knowing its end: the start month is enough to name it.
  const label = (start: string) => monthTitle(current && start === current.start ? current : { start, end: addDays(start, 27) }, i18n.language);

  const body = (): CreateMonthRequest['source'] | null => {
    if (source === 'template') return templateId ? { kind: 'template', templateId } : null;
    if (source === 'month') return from ? { kind: 'month', monthStart: from, includeOneOff } : null;
    return { kind: source };
  };
  const create = async () => {
    const src = body();
    if (!chosen || !src || busy) return;
    setError(null);
    setBusy(true);
    try {
      client.setQueryData(planningKeys.month(budgetId, chosen), await planningApi.createMonth(budgetId, { periodStart: chosen, source: src }));
      void client.invalidateQueries({ queryKey: planningKeys.months(budgetId) });
      void client.invalidateQueries({ queryKey: dashboardKeys.all(budgetId) });
      void navigate(`${months}/${chosen}`, { replace: true });
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  const code = error instanceof ApiError ? error.code : null;
  const exists = code === 'MONTH_EXISTS';
  const noPrevious = code === 'INVALID_MONTH' && source === 'previous';
  if (budget.data && !canCreate) return <Navigate to={months} replace />;
  return (
    <ResponsivePanel open onClose={close} title={t('planning.new.title')}>
      <form noValidate onSubmit={onSubmit(() => void create())} className="flex flex-col gap-4">
        <Choices showLabel label={t('planning.new.period')} value={chosen} onChange={setPeriod} options={periods.map((p) => ({ value: p, label: label(p) }))} />
        <Choices<SourceKind>
          showLabel
          label={t('planning.new.source')}
          value={source}
          onChange={setSource}
          options={[
            ...(from ? [{ value: 'month' as const, label: t('planning.new.fromMonth', { month: label(from) }) }] : []),
            { value: 'previous', label: t('planning.new.previous'), detail: t('planning.new.previousDetail') },
            { value: 'template', label: t('planning.new.template'), disabled: !list?.length, detail: list && !list.length ? t('planning.new.noTemplates') : undefined },
            { value: 'scratch', label: t('planning.new.scratch') },
          ]}
        />
        {source === 'template' && list ? (
          <Choices
            showLabel
            label={t('planning.templates.title')}
            value={templateId}
            onChange={setTemplateId}
            options={list.map((tpl) => ({ value: tpl.id as string, label: tpl.name, detail: t('planning.templates.lines', { count: tpl.lineCount }) }))}
          />
        ) : null}
        {source === 'month' ? <SwitchRow label={t('planning.new.includeOneOff')} checked={includeOneOff} onChange={setIncludeOneOff} /> : null}
        <div role="status" className="flex flex-col gap-2 empty:hidden">
          {noPrevious ? <Text type="smallBold">{t('planning.new.noPrevious')}</Text> : null}
          {exists ? (
            <>
              <Text type="smallBold">{t('planning.new.exists')}</Text>
              <ButtonLink variant="secondary" label={t('planning.new.open')} to={`${months}/${chosen}`} replace />
            </>
          ) : null}
        </div>
        <ErrorBanner message={error && !noPrevious && !exists ? errorMessage(t, error) : null} />
        <Button type="submit" label={t('planning.new.create')} disabled={!chosen || !body()} loading={busy} />
      </form>
    </ResponsivePanel>
  );
}
