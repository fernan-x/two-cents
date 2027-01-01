import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useNavigate, useParams } from 'react-router';

import { FileDrop } from '@/components/file-drop';
import { ErrorBanner, FormScreen } from '@/components/form';
import { Text } from '@/components/text';
import { Card, IconLabel } from '@/components/ui';
import { useCan } from '@/features/budgets/use-can';
import { importStore } from '@/features/planning/import/import-store';
import { OfflineBanner } from '@/features/planning/offline-banner';

/** Spec 003 US8: a .xlsx or .ods spreadsheet is read in the browser, then reviewed (research R16). */
export default function MonthsImport() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const budgetId = useParams().budgetId!;
  const root = `/budgets/${budgetId}/months`;
  const canCreate = useCan(budgetId, 'entries.write');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!canCreate) return <Navigate to={root} replace />;

  const take = async (file: File) => {
    setError(null);
    setBusy(true);
    try {
      // Only this page needs the spreadsheet reader, which is large.
      const { readWorkbook } = await import('@/features/planning/import/read-workbook');
      const result = await readWorkbook(file);
      if (result.kind !== 'ok') return setError(t(`planning.import.${result.kind}`, { name: result.fileName }));
      importStore.set(budgetId, result.workbook);
      void navigate(`${root}/import/preview`);
    } catch {
      // The reader itself could not be loaded.
      setError(t('errors.NETWORK'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <FormScreen title={t('planning.import.title')} back={root}>
      <OfflineBanner />
      <Card>
        <Text>{t('planning.import.intro')}</Text>
        <IconLabel icon="info" label={t('planning.import.formats')} />
      </Card>
      <ErrorBanner message={error} />
      <FileDrop label={t('planning.import.pick')} accept=".xlsx,.ods" busy={busy} onFile={(file) => void take(file)} />
    </FormScreen>
  );
}
