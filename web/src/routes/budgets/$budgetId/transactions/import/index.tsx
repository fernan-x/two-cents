import type { CsvMapping } from '@two-cents/shared/contracts';
import { headerFingerprint, proposeCsvMapping, rowsFromCsv } from '@two-cents/shared/domain';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useNavigate, useParams } from 'react-router';

import { ApiError } from '@/auth/api-client';
import { errorMessage } from '@/auth/error-message';
import { FileDrop } from '@/components/file-drop';
import { Button, ErrorBanner, FormScreen } from '@/components/form';
import { Text } from '@/components/text';
import { Card } from '@/components/ui';
import { useBudget, useCan } from '@/features/budgets/use-can';
import { OfflineBanner } from '@/features/planning/offline-banner';
import { useIsOnline } from '@/features/planning/online';
import { useMonth } from '@/features/planning/use-month';
import { trackingApi } from '@/features/tracking/api';
import { buildReviewRows } from '@/features/tracking/csv/import-model';
import { csvImportStore } from '@/features/tracking/csv/import-store';
import { readCsv } from '@/features/tracking/csv/read-csv';
import { newId } from '@/features/tracking/ids';
import { Chip, ChipRow } from '@/features/tracking/quick-add-form';
import { useHints } from '@/features/tracking/use-tracking';

/** As many as the server takes at once. */
const MAX_ROWS = 1000;
type Column = 'dateColumn' | 'amountColumn' | 'debitColumn' | 'creditColumn';

/**
 * First step of the CSV import (spec 004 US9): which account the statement comes from, the file, and
 * which column is which the first time a bank's format is seen. That answer is remembered (FR-040).
 */
export default function TransactionsImport() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const online = useIsOnline();
  const budgetId = useParams().budgetId!;
  const parent = `/budgets/${budgetId}`;
  const budget = useBudget(budgetId).data;
  const canWrite = useCan(budgetId, 'transactions.write');
  const month = useMonth(budgetId, budget?.currentMonth.start ?? '', { enabled: !!budget });
  const hints = useHints(budgetId).data;
  const [account, setAccount] = useState<'joint' | 'member'>('joint');
  const [problem, setProblem] = useState<string | null>(null);
  const [rows, setRows] = useState<string[][]>([]);
  const [mapping, setMapping] = useState<CsvMapping | null>(null);
  const [header, setHeader] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  if (!budget) return null;
  if (!canWrite) return <Navigate to={parent} replace />;

  const review = async (all: string[][], m: CsvMapping) => {
    // The lines of the month, to suggest one for each row; the file may be given before they are here.
    const lines = (month.data ?? (await month.refetch()).data)?.lines ?? [];
    const me = budget.members.find((x) => x.isMe)?.membershipId ?? '';
    const read = rowsFromCsv(all, m, budget.currency);
    if (read.length > MAX_ROWS) return setProblem(t('web.tooManyRows', { max: MAX_ROWS }));
    csvImportStore.budgetId = budgetId;
    csvImportStore.account = account;
    csvImportStore.review = buildReviewRows(read, { payerKey: account === 'joint' ? 'joint' : `member:${me}`, me, lines, hints, newId: () => newId() });
    void navigate(`/budgets/${budgetId}/transactions/import/review`);
  };
  const take = async (chosen: File) => {
    setProblem(null);
    setMapping(null);
    setBusy(true);
    try {
      const file = await readCsv(chosen).catch(() => null);
      if (!file) return setProblem(t('tracking.import.unreadableFile'));
      const proposed = proposeCsvMapping(file.rows, file.delimiter, file.encoding);
      const head = file.rows[proposed?.skipRows ?? 0] ?? [];
      setRows(file.rows);
      const known = await trackingApi.csvMapping(budgetId, headerFingerprint(head)).catch((e: unknown) => {
        if (e instanceof ApiError && e.code === 'NOT_FOUND') return null;
        throw e;
      });
      if (known) return await review(file.rows, known);
      setHeader(head);
      setMapping(
        proposed ?? {
          delimiter: file.delimiter,
          encoding: file.encoding,
          dateColumn: 0,
          dateFormat: 'DD/MM/YYYY',
          labelColumns: [Math.min(1, head.length - 1)],
          amountColumn: Math.min(2, head.length - 1),
          debitColumn: null,
          creditColumn: null,
          skipRows: 0,
        },
      );
    } catch (e) {
      setProblem(errorMessage(t, e));
    } finally {
      setBusy(false);
    }
  };
  const confirmMapping = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await trackingApi.saveCsvMapping(budgetId, headerFingerprint(header), mapping!);
      await review(rows, mapping!);
    } catch (e) {
      setProblem(errorMessage(t, e));
    } finally {
      setBusy(false);
    }
  };

  const columns = (title: string, key: Column | 'labelColumns', optional = false) =>
    mapping ? (
      <ChipRow title={title}>
        {optional ? <Chip label="—" selected={mapping[key as Column] === null} onClick={() => setMapping({ ...mapping, [key]: null })} /> : null}
        {header.map((name, i) => (
          <Chip
            key={i}
            label={name || `#${i + 1}`}
            selected={key === 'labelColumns' ? mapping.labelColumns[0] === i : mapping[key] === i}
            onClick={() => setMapping(key === 'labelColumns' ? { ...mapping, labelColumns: [i] } : { ...mapping, [key]: i })}
          />
        ))}
      </ChipRow>
    ) : null;
  return (
    <FormScreen title={t('tracking.import.title')} back={parent}>
      <OfflineBanner />
      <ChipRow title={t('tracking.import.account')}>
        <Chip label={t('tracking.import.jointAccount')} selected={account === 'joint'} onClick={() => setAccount('joint')} />
        <Chip label={t('tracking.import.myAccount')} selected={account === 'member'} onClick={() => setAccount('member')} />
      </ChipRow>
      <FileDrop label={t('tracking.import.pick')} accept=".csv,.txt,text/csv,text/plain" busy={busy} disabled={!online} onFile={(file) => void take(file)} />
      <ErrorBanner message={problem} />
      {mapping ? (
        <Card>
          <Text as="h2" type="section">
            {t('tracking.import.mapping')}
          </Text>
          {columns(t('tracking.import.dateColumn'), 'dateColumn')}
          <div className="flex flex-wrap gap-2">
            <Chip label="JJ/MM/AAAA" selected={mapping.dateFormat === 'DD/MM/YYYY'} onClick={() => setMapping({ ...mapping, dateFormat: 'DD/MM/YYYY' })} />
            <Chip label="AAAA-MM-JJ" selected={mapping.dateFormat === 'YYYY-MM-DD'} onClick={() => setMapping({ ...mapping, dateFormat: 'YYYY-MM-DD' })} />
          </div>
          {columns(t('tracking.import.labelColumn'), 'labelColumns')}
          {columns(t('tracking.import.amountColumn'), 'amountColumn', true)}
          {columns(t('tracking.import.debitColumn'), 'debitColumn', true)}
          {columns(t('tracking.import.creditColumn'), 'creditColumn', true)}
          <Button label={t('common.continue')} loading={busy} disabled={mapping.amountColumn === null && mapping.debitColumn === null && mapping.creditColumn === null} onClick={() => void confirmMapping()} />
        </Card>
      ) : null}
    </FormScreen>
  );
}
