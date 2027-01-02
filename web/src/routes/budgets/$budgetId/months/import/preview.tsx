import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { type BudgetDetail, CATEGORY_SYSTEM_KEYS, type ImportPreviewResult } from '@two-cents/shared/contracts';
import { budgetMonthFor, type Group, type Kind, monthLabelFor, type ProposedRow, proposeSheetMapping } from '@two-cents/shared/domain';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';

import { errorMessage } from '@/auth/error-message';
import { Amount } from '@/components/amount';
import { BackLink } from '@/components/back-link';
import { Button, ButtonLink, ErrorBanner, FormScreen } from '@/components/form';
import { Icon } from '@/components/icon';
import { Loading } from '@/components/loading';
import { PageTitle } from '@/components/page-title';
import { Text } from '@/components/text';
import { Card, CircleIconButton, IconLabel } from '@/components/ui';
import { SwitchRow } from '@/components/ui/switch';
import { formatMinor } from '@/features/budgets/format';
import { useBudget, useCan } from '@/features/budgets/use-can';
import { AmountField, amountInputText } from '@/features/planning/amount-field';
import { planningApi } from '@/features/planning/api';
import { blockingRows, buildImportRequest, effectiveRow, importBlocker, periodStartFor, type RowEdit, type SheetState } from '@/features/planning/import/build-import';
import { importStore } from '@/features/planning/import/import-store';
import type { Workbook } from '@/features/planning/import/read-workbook';
import { monthTitle } from '@/features/planning/month-label';
import { planningKeys } from '@/features/planning/query-keys';
import { Chip, ChipRow } from '@/features/tracking/quick-add-form';
import { useUnsavedGuard } from '@/layout/unsaved-guard';
import { cn } from '@/lib/cn';

type Preview = ImportPreviewResult['months'][number];
type Member = { membershipId: string; firstName: string };
const GROUPS: Group[] = ['personal', 'recurring_shared', 'one_off_shared'];
const KINDS: Kind[] = ['expense', 'savings'];
const CHECK_DELAY_MS = 500;
const rulesOf = (startDay: number) => [{ effectiveFrom: '1900-01-01', startDay }];

/** Start of the month before or after `start`, for a budget whose months start on `startDay`. */
function shiftPeriod(start: string, startDay: number, by: number): string {
  const { year, month } = monthLabelFor(budgetMonthFor(start, rulesOf(startDay)));
  const d = new Date(Date.UTC(year, month - 1 + by, 1));
  return periodStartFor({ year: d.getUTCFullYear(), month: d.getUTCMonth() + 1 }, startDay);
}

/**
 * Spec 003 US8 (FR-040 to FR-043): each sheet becomes a month; every row can be corrected or skipped.
 * The server works out each month again after every change, without saving, and what is left is shown
 * next to the spreadsheet's own figure. Nothing is saved until "Importer".
 */
export default function MonthsImportPreview() {
  const { t } = useTranslation();
  const budgetId = useParams().budgetId!;
  const root = `/budgets/${budgetId}/months`;
  const budget = useBudget(budgetId).data;
  const canCreate = useCan(budgetId, 'entries.write');
  // The same saved list as the page of all months.
  const months = useInfiniteQuery({
    queryKey: planningKeys.months(budgetId),
    queryFn: ({ pageParam }) => planningApi.months(budgetId, pageParam ?? undefined),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
  });
  const [workbook] = useState(() => importStore.get(budgetId));
  if (budget && !canCreate) return <Navigate to={root} replace />;
  if (workbook && budget && months.data) return <Review budget={budget} workbook={workbook} existing={months.data.pages.flatMap((p) => p.months.map((m) => m.start))} />;
  return (
    <FormScreen title={t('planning.import.previewTitle')} back={`${root}/import`}>
      {!workbook ? (
        <>
          <Text>{t('planning.import.noWorkbook')}</Text>
          <ButtonLink label={t('planning.import.pick')} to={`${root}/import`} />
        </>
      ) : months.error ? (
        <>
          <ErrorBanner message={errorMessage(t, months.error)} />
          <Button label={t('common.retry')} loading={months.isFetching} onClick={() => void months.refetch()} />
        </>
      ) : (
        <Loading />
      )}
    </FormScreen>
  );
}

function Review({ budget, workbook, existing }: { budget: BudgetDetail; workbook: Workbook; /** Starts of the months that exist: their sheets are left out from the beginning. */ existing: string[] }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const client = useQueryClient();
  const budgetId = budget.id;
  const root = `/budgets/${budgetId}/months`;
  const categories = useQuery({ queryKey: planningKeys.categories(budgetId), queryFn: () => planningApi.categories(budgetId) });
  const { currency, monthStartDay: startDay } = budget;
  // As they were when the page opened: a refresh of the budget must not undo the review.
  const [members] = useState<Member[]>(() => budget.members.filter((m) => m.role !== 'viewer').map((m) => ({ membershipId: m.membershipId, firstName: m.displayName })));
  const [states, setStates] = useState<SheetState[]>(() =>
    workbook.sheets.map((s) => {
      const sheet = proposeSheetMapping(s.name, s.grid, members);
      const empty = Object.keys(sheet.memberColumns).length === 0 || sheet.rows.length + sheet.incomes.length === 0;
      const periodStart = sheet.period ? periodStartFor(sheet.period, startDay) : null;
      return { sheet, periodStart, skipped: empty || (periodStart !== null && existing.includes(periodStart)), edits: {} };
    }),
  );
  const release = useUnsavedGuard(states.length > 0);

  // Checked by the server a moment after each change (FR-042); a month that already exists is skipped once.
  const [previews, setPreviews] = useState<Record<string, Preview>>({});
  const [checked, setChecked] = useState<SheetState[] | null>(null);
  const [checkError, setCheckError] = useState<unknown>(null);
  const conflictSeen = useRef(new Set(existing));
  const exists = (start: string | null) => start !== null && (existing.includes(start) || previews[start]?.conflict === 'exists');
  const known = categories.data?.categories;
  const request = useMemo(() => (known ? buildImportRequest(states, known, currency) : null), [states, known, currency]);
  useEffect(() => {
    if (!request?.months.length) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const { months } = await planningApi.importPreview(budgetId, request);
        if (cancelled) return;
        setCheckError(null);
        setPreviews((old) => ({ ...old, ...Object.fromEntries(months.map((m) => [m.periodStart, m])) }));
        const taken = new Set(months.filter((m) => m.conflict === 'exists' && !conflictSeen.current.has(m.periodStart)).map((m) => m.periodStart));
        taken.forEach((start) => conflictSeen.current.add(start));
        if (taken.size) setStates((all) => all.map((s) => (s.periodStart && taken.has(s.periodStart) ? { ...s, skipped: true } : s)));
      } catch (e) {
        if (!cancelled) setCheckError(e);
      }
      if (!cancelled) setChecked(states);
    }, CHECK_DELAY_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [request, states, budgetId]);

  const [committing, setCommitting] = useState(false);
  const [commitError, setCommitError] = useState<unknown>(null);

  const checking = !!request?.months.length && checked !== states;
  const blocker = importBlocker(states, currency);
  const included = states.filter((s) => !s.skipped);
  const starts = included.map((s) => s.periodStart);
  const conflict = included.some((s) => exists(s.periodStart));
  const twice = starts.some((start, i) => start !== null && starts.indexOf(start) !== i);
  const problem = blocker ? t(`planning.import.blocked_${blocker}`) : conflict ? t('planning.import.exists') : twice ? t('web.sameMonthTwice') : null;

  const commit = async () => {
    if (!request) return;
    setCommitError(null);
    setCommitting(true);
    try {
      await planningApi.importCommit(budgetId, request);
      importStore.clear();
      release();
      await client.invalidateQueries({ queryKey: planningKeys.all(budgetId) });
      toast(t('planning.import.done', { count: included.length }));
      void navigate(root);
    } catch (e) {
      setCommitError(e);
      setCommitting(false);
    }
  };
  return (
    <div className="mx-auto flex w-full max-w-160 flex-col gap-4 p-6 desktop:max-w-280">
      <BackLink to={`${root}/import`} />
      <PageTitle>{t('planning.import.previewTitle')}</PageTitle>
      <Text type="small" color="muted" className="break-words">
        {workbook.fileName}
      </Text>
      {states.map((state, i) => (
        <SheetCard
          key={i}
          state={state}
          preview={state.periodStart ? previews[state.periodStart] : undefined}
          exists={exists(state.periodStart)}
          currency={currency}
          startDay={startDay}
          fallbackStart={budget.currentMonth.start}
          members={members}
          onChange={(change) => setStates((all) => all.map((s, n) => (n === i ? change(s) : s)))}
        />
      ))}
      <Text role="status" type="small" color="muted" className="empty:hidden">
        {checking ? t('planning.import.checking') : null}
      </Text>
      <ErrorBanner message={commitError ? errorMessage(t, commitError) : checkError ? errorMessage(t, checkError) : categories.error ? errorMessage(t, categories.error) : null} />
      {problem ? <IconLabel icon="alert" label={problem} /> : null}
      <div className="flex flex-col gap-3 desktop:flex-row-reverse desktop:justify-start">
        <Button label={t('planning.import.confirm', { count: included.length })} loading={committing} disabled={!!problem || !request || checking} onClick={() => void commit()} />
        <ButtonLink variant="secondary" label={t('planning.import.cancel')} to={`${root}/import`} />
      </div>
    </div>
  );
}

function SheetCard({ state, preview, exists, currency, startDay, fallbackStart, members, onChange }: { state: SheetState; preview: Preview | undefined; exists: boolean; currency: string; startDay: number; fallbackStart: string; members: Member[]; onChange: (change: (s: SheetState) => SheetState) => void }) {
  const { t, i18n } = useTranslation();
  const { sheet } = state;
  const [open, setOpen] = useState<number | null>(null);
  const money = (minor: string) => formatMinor(minor, currency, i18n.language);
  const title = state.periodStart ? monthTitle(budgetMonthFor(state.periodStart, rulesOf(startDay)), i18n.language) : null;
  const shift = (by: number) => {
    const from = state.periodStart ?? fallbackStart;
    onChange((s) => ({ ...s, periodStart: shiftPeriod(from, startDay, s.periodStart ? by : 0) }));
  };
  const name = (id: string) => members.find((m) => m.membershipId === id)?.firstName ?? '';
  const blocking = new Set(blockingRows(state, currency).map((r) => r.rowIndex));
  const memberIds = Object.keys(sheet.memberColumns);
  const heading = t('planning.import.sheet', { name: sheet.sheetName });
  return (
    <Card role="group" aria-label={heading}>
      <Text as="h2" type="section" className="break-words">
        {heading}
      </Text>
      <div className="flex items-center gap-2 desktop:max-w-100">
        <CircleIconButton icon="arrowL" label={t('planning.import.prevMonth')} onClick={() => shift(-1)} />
        <span role="status" className="flex flex-1 flex-col text-center">
          <Text type="small" color="muted">
            {t('planning.import.period')}
          </Text>
          <Text type="smallBold">{title ?? t('planning.import.noPeriod')}</Text>
        </span>
        <CircleIconButton icon="arrowR" label={t('planning.import.nextMonth')} onClick={() => shift(1)} />
      </div>
      <div className="desktop:max-w-100">
        <SwitchRow label={t('planning.import.skipSheet')} checked={state.skipped} onChange={(skipped) => onChange((s) => ({ ...s, skipped }))} />
      </div>
      {!memberIds.length ? <IconLabel icon="alert" label={t('planning.import.noMembers')} /> : null}
      {exists ? <IconLabel icon="alert" label={t('planning.import.exists')} /> : null}

      {!state.skipped && memberIds.length ? (
        <>
          <Text type="small" color="muted">
            {[preview ? t(`planning.import.status_${preview.status}`) : null, t('planning.import.incomes', { count: sheet.incomes.length })].filter(Boolean).join(' · ')}
          </Text>
          <Text as="h3" type="smallBold">
            {t('planning.import.compare')}
          </Text>
          <ul className="flex flex-col gap-3 desktop:flex-row desktop:flex-wrap desktop:gap-8">
            {memberIds.map((id) => {
              const fromSheet = sheet.sheetTotals.whatsLeft[id];
              const fromApp = preview?.summary.members.find((m) => m.membershipId === id)?.whatsLeftMinor;
              const difference = fromSheet != null && fromApp != null ? BigInt(fromApp) - fromSheet : null;
              return (
                <li key={id} className="flex flex-col gap-1">
                  <Text type="smallBold">{name(id)}</Text>
                  <Text type="small">{fromSheet != null ? t('planning.import.sheetValue', { amount: money(fromSheet.toString()) }) : t('planning.import.sheetMissing')}</Text>
                  {fromApp != null ? <Text type="small">{t('planning.import.appValue', { amount: money(fromApp) })}</Text> : null}
                  {difference === null ? null : difference === 0n ? <IconLabel icon="check" label={t('planning.import.same')} /> : <IconLabel icon="alert" label={t('planning.import.difference', { amount: money(difference.toString()) })} />}
                </li>
              );
            })}
          </ul>
          {preview?.issues.map((issue) => (
            <IconLabel key={`${issue.lineIndex}-${issue.code}`} icon="alert" label={t('planning.import.serverIssue', { index: issue.lineIndex + 1, error: t(`errors.${issue.code}`, { defaultValue: issue.code }) })} />
          ))}
          <Text as="h3" type="smallBold">
            {t('planning.import.rows')}
          </Text>
          <ul className="flex flex-col">
            {sheet.rows.map((row) => (
              <RowItem
                key={row.rowIndex}
                row={row}
                edit={state.edits[row.rowIndex]}
                blocking={blocking.has(row.rowIndex)}
                open={open === row.rowIndex}
                onToggle={() => setOpen(open === row.rowIndex ? null : row.rowIndex)}
                currency={currency}
                memberIds={memberIds}
                name={name}
                onEdit={(edit) => onChange((s) => ({ ...s, edits: { ...s.edits, [row.rowIndex]: { ...s.edits[row.rowIndex], ...edit } } }))}
              />
            ))}
          </ul>
        </>
      ) : null}
    </Card>
  );
}

function RowItem({ row: proposed, edit, blocking, open, onToggle, currency, memberIds, name, onEdit }: { row: ProposedRow; edit: RowEdit | undefined; blocking: boolean; open: boolean; onToggle: () => void; currency: string; memberIds: string[]; name: (id: string) => string; onEdit: (edit: RowEdit) => void }) {
  const { t, i18n } = useTranslation();
  const row = effectiveRow(proposed, edit, currency);
  const skipped = edit?.skipped === true;
  const texts =
    edit?.amountTexts ??
    Object.fromEntries(
      memberIds.map((id) => {
        const v = proposed.amounts[id];
        return [id, v == null ? '' : amountInputText(v.toString(), i18n.language)];
      }),
    );
  const detail = [row.group ? t(`planning.groupsShort.${row.group}`) : null, t(`planning.kinds.${row.kind}`), row.categoryKey ? t(`planning.categories.${row.categoryKey}`) : null];
  return (
    <li className={cn('border-t', blocking && 'border-l-4 border-l-danger pl-2')}>
      <button type="button" aria-expanded={open} onClick={onToggle} className="flex min-h-11 w-full items-center gap-3 rounded-sm py-2 text-left hover:bg-background-selected">
        <span className="grid min-w-0 flex-1 gap-x-6 gap-y-1 desktop:auto-cols-[10rem] desktop:grid-flow-col desktop:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] desktop:items-center">
          <span className="flex min-w-0 flex-col items-start gap-1">
            <Text type="smallBold" className={cn('break-words', skipped && 'line-through')}>
              {row.label}
            </Text>
            {skipped ? <IconLabel icon="x" label={t('planning.import.skippedRow')} /> : row.issues.map((issue) => <IconLabel key={issue} icon="alert" label={t(`planning.import.issue_${issue}`)} />)}
          </span>
          <Text type="small" color="muted">
            {detail.filter(Boolean).join(' · ')}
          </Text>
          {memberIds.map((id) => (
            <span key={id} className={cn('flex justify-between gap-2', row.amounts[id] == null && 'max-desktop:hidden')}>
              <Text type="small" color="muted" className="min-w-0 truncate">
                {name(id)}
              </Text>
              {row.amounts[id] == null ? <Text type="small">–</Text> : <Amount minor={row.amounts[id].toString()} currency={currency} type="small" />}
            </span>
          ))}
        </span>
        <Icon name={open ? 'chevU' : 'chevD'} size={16} className="text-muted-text" />
      </button>
      {open ? (
        <div className="flex flex-col gap-4 pt-1 pb-4">
          <div className="desktop:max-w-100">
            <SwitchRow label={t('planning.import.skipRow')} checked={skipped} onChange={(value) => onEdit({ skipped: value })} />
          </div>
          <ChipRow title={t('planning.import.group')}>
            {GROUPS.map((g) => (
              <Chip key={g} label={t(`planning.groups.${g}`)} selected={row.group === g} onClick={() => onEdit({ group: g })} />
            ))}
          </ChipRow>
          <ChipRow title={t('planning.import.kind')}>
            {KINDS.map((k) => (
              <Chip key={k} label={t(`planning.kinds.${k}`)} selected={row.kind === k} onClick={() => onEdit({ kind: k })} />
            ))}
          </ChipRow>
          <ChipRow title={t('planning.import.category')}>
            <Chip label={t('planning.import.noCategory')} selected={row.categoryKey === null} onClick={() => onEdit({ categoryKey: null })} />
            {CATEGORY_SYSTEM_KEYS.map((key) => (
              <Chip key={key} label={t(`planning.categories.${key}`)} selected={row.categoryKey === key} onClick={() => onEdit({ categoryKey: key })} />
            ))}
          </ChipRow>
          <div className="grid gap-3 desktop:grid-cols-3">
            {memberIds.map((id) => (
              <AmountField key={id} label={name(id)} currency={currency} value={texts[id] ?? ''} onChange={(text) => onEdit({ amountTexts: { ...texts, [id]: text } })} />
            ))}
          </div>
          <Button variant="link" label={t('planning.import.close')} onClick={onToggle} className="self-start" />
        </div>
      ) : null}
    </li>
  );
}
