import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';

import { errorMessage } from '@/auth/error-message';
import { Amount } from '@/components/amount';
import { BackLink } from '@/components/back-link';
import { Button, ButtonLink, ErrorBanner, FormScreen } from '@/components/form';
import { PageTitle } from '@/components/page-title';
import { Text } from '@/components/text';
import { Card } from '@/components/ui';
import { CheckboxRow } from '@/components/ui/checkbox';
import { formatDay } from '@/features/budgets/format';
import { useBudget } from '@/features/budgets/use-can';
import { dashboardKeys } from '@/features/dashboard/query-keys';
import { useMonth } from '@/features/planning/use-month';
import { trackingApi } from '@/features/tracking/api';
import { applyDryRun, canConfirm, toRequestRows } from '@/features/tracking/csv/import-model';
import { csvImportStore } from '@/features/tracking/csv/import-store';
import { trackingKeys } from '@/features/tracking/query-keys';
import { Chip, ChipRow } from '@/features/tracking/quick-add-form';
import { StateBadge } from '@/features/tracking/tracking-cards';
import { useUnsavedGuard } from '@/layout/unsaved-guard';

type ClosedAction = 'reopen' | 'move_to_current' | 'skip';
const COLUMNS = 'desktop:grid-cols-[minmax(0,2fr)_7rem_minmax(0,1fr)_minmax(0,1.4fr)_7rem]';

/**
 * Second step of the CSV import (spec 004 US9, FR-041 to FR-043): every row with its suggested line
 * and a checkbox; possible duplicates are unchecked and unreadable rows cannot be chosen. Nothing is
 * saved before "Importer".
 */
export default function ImportReview() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const client = useQueryClient();
  const budgetId = useParams().budgetId!;
  const start = `/budgets/${budgetId}/transactions/import`;
  const budget = useBudget(budgetId).data;
  const month = useMonth(budgetId, budget?.currentMonth.start ?? '', { enabled: !!budget }).data;
  const [{ account, read }] = useState(() => ({ account: { kind: csvImportStore.account }, read: csvImportStore.budgetId === budgetId ? csvImportStore.review : [] }));
  /** What the person chose themselves, over what is proposed. */
  const [chosen, setChosen] = useState<Record<string, boolean>>({});
  const [closedAction, setClosedAction] = useState<ClosedAction>('skip');
  const [error, setError] = useState<unknown>(null);
  const [saving, setSaving] = useState(false);
  const release = useUnsavedGuard(read.length > 0);

  const request = toRequestRows(read);
  // Asked once: possible duplicates must be known before anything can be imported.
  const check = useQuery({
    queryKey: ['csv-import-check', read[0]?.rowId],
    queryFn: () => trackingApi.importTransactions(budgetId, { dryRun: true, account, rows: request }),
    enabled: request.length > 0,
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
  if (!read.length)
    return (
      <FormScreen title={t('tracking.import.review')} back={start}>
        <Text>{t('web.importNothing')}</Text>
        <ButtonLink label={t('tracking.import.pick')} to={start} />
      </FormScreen>
    );

  const rows = (check.data ? applyDryRun(read, check.data) : read).map((r) => ({ ...r, include: chosen[r.rowId] ?? r.include }));
  const included = rows.filter((r) => r.include);
  const hasClosed = included.some((r) => r.monthStatus === 'closed');
  const lineLabel = (id: string | null) => (id ? month?.lines.find((l) => l.id === id)?.label : null) ?? t('tracking.unassigned');
  const currency = budget?.currency ?? 'EUR';

  const confirm = async () => {
    setSaving(true);
    setError(null);
    try {
      const result = await trackingApi.importTransactions(budgetId, { dryRun: false, account, ...(hasClosed ? { closedMonthAction: closedAction } : {}), rows: toRequestRows(rows) });
      for (const queryKey of [trackingKeys.all(budgetId), dashboardKeys.all(budgetId)]) void client.invalidateQueries({ queryKey });
      csvImportStore.review = [];
      release();
      toast(t('tracking.import.done', { count: result.created ?? 0 }));
      void navigate(`/budgets/${budgetId}`);
    } catch (e) {
      setError(e);
      setSaving(false);
    }
  };
  return (
    <div className="mx-auto flex w-full max-w-160 flex-col gap-4 p-6 desktop:max-w-280">
      <BackLink to={start} />
      <PageTitle>{t('tracking.import.review')}</PageTitle>
      <Text role="status" color="muted">
        {check.isFetching ? t('web.importChecking') : t('web.rowCount', { count: rows.length })}
      </Text>
      <Card className="gap-0 py-2">
        <div aria-hidden className={`hidden gap-4 pb-2 pl-9 desktop:grid ${COLUMNS}`}>
          {[t('tracking.import.labelColumn'), t('tracking.import.dateColumn'), t('tracking.quickAdd.line'), '', t('tracking.import.amountColumn')].map((h, i) => (
            <Text key={i} type="smallBold" color="muted" className={i === 4 ? 'text-right' : undefined}>
              {h}
            </Text>
          ))}
        </div>
        <ul>
          {rows.map((r) => (
            <li key={r.rowId} className="border-t first:border-t-0 desktop:first:border-t">
              <CheckboxRow
                checked={r.include}
                disabled={r.error !== null || r.monthStatus === 'missing'}
                onChange={(include) => setChosen((all) => ({ ...all, [r.rowId]: include }))}
                label={
                  <span className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 ${COLUMNS}`}>
                    <Text className="break-words">{r.label}</Text>
                    <Text type="small" color="muted" className="col-start-1 desktop:col-auto">
                      {r.date ? formatDay(r.date, i18n.language, true) : '—'}
                    </Text>
                    <Text type="small" color="muted" className="col-start-1 desktop:col-auto">
                      {lineLabel(r.lineId)}
                    </Text>
                    <span className="col-start-1 flex flex-wrap gap-2 empty:hidden desktop:col-auto desktop:empty:block">
                      {r.error ? <StateBadge icon="alert" tone="danger" label={t('tracking.import.unreadable')} /> : null}
                      {r.alreadyImported ? <StateBadge icon="check" tone="primary" label={t('tracking.import.alreadyImported')} /> : null}
                      {!r.alreadyImported && r.duplicateOf ? <StateBadge icon="copy" tone="warning" label={t('tracking.import.duplicate')} /> : null}
                      {r.direction === 'credit' ? <StateBadge icon="info" tone="primary" label={t('tracking.import.refundQuestion')} /> : null}
                      {r.monthStatus === 'missing' ? <StateBadge icon="alert" tone="warning" label={t('tracking.import.missingMonth')} /> : null}
                      {r.monthStatus === 'closed' ? <StateBadge icon="lock" tone="warning" label={t('tracking.closedMonth.title')} /> : null}
                    </span>
                    <span className="col-start-2 row-start-1 text-right desktop:col-auto desktop:row-auto">{r.amountMinor ? <Amount minor={r.amountMinor} currency={currency} type="smallBold" /> : null}</span>
                  </span>
                }
              />
            </li>
          ))}
        </ul>
      </Card>
      {hasClosed ? (
        <Card>
          <ChipRow title={t('tracking.import.closedMonths')}>
            {(['skip', 'move_to_current', 'reopen'] as const).map((a) => (
              <Chip key={a} label={t(a === 'skip' ? 'tracking.import.skip' : a === 'reopen' ? 'tracking.closedMonth.reopen' : 'tracking.closedMonth.moveToCurrent')} selected={closedAction === a} onClick={() => setClosedAction(a)} />
            ))}
          </ChipRow>
        </Card>
      ) : null}
      <ErrorBanner message={error ? errorMessage(t, error) : check.error ? errorMessage(t, check.error) : null} />
      {check.error ? <Button variant="secondary" label={t('common.retry')} loading={check.isFetching} onClick={() => void check.refetch()} /> : null}
      <div className="flex flex-col gap-3 desktop:flex-row-reverse desktop:justify-start">
        <Button label={t('tracking.import.confirm', { count: included.length })} loading={saving} disabled={!check.data || !canConfirm(rows)} onClick={() => void confirm()} />
        <ButtonLink label={t('common.cancel')} variant="secondary" to={start} />
      </div>
    </div>
  );
}
