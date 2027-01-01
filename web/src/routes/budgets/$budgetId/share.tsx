import { forSharing } from '@two-cents/shared/domain';
import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useParams, useSearchParams } from 'react-router';
import { toast } from 'sonner';

import { Button, ErrorBanner, FormScreen } from '@/components/form';
import { Loading } from '@/components/loading';
import { Text } from '@/components/text';
import { useNames } from '@/features/dashboard/context';
import { dashboardInput } from '@/features/dashboard/local-dashboard';
import { type ShareFormat, shareSummary } from '@/features/dashboard/share-files';
import { SummaryCard } from '@/features/dashboard/summary-card';
import { useDashboard } from '@/features/dashboard/use-dashboard';
import { monthTitle } from '@/features/planning/month-label';
import { useIsOnline } from '@/features/planning/online';

/** Preview the month's summary, then share it. Nothing leaves the browser before a click (spec 005 FR-027). */
export default function SharePage() {
  const budgetId = useParams().budgetId!;
  const monthStart = useSearchParams()[0].get('month');
  return monthStart ? <Share key={monthStart} budgetId={budgetId} monthStart={monthStart} /> : <Navigate to={`/budgets/${budgetId}`} replace />;
}

function Share({ budgetId, monthStart }: { budgetId: string; monthStart: string }) {
  const { t, i18n } = useTranslation();
  const online = useIsOnline();
  const { data, month, rows, today, isPending, error } = useDashboard(budgetId, monthStart);
  const { nameOf } = useNames(budgetId, month);
  const card = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState<ShareFormat | null>(null);
  const [failed, setFailed] = useState(false);
  const ready = data?.state === 'ready' ? data : null;
  const summary = useMemo(() => (ready && month ? forSharing(dashboardInput(month, rows, ready, today)) : null), [ready, month, rows, today]);
  const period = ready && { start: ready.monthStart, end: ready.monthEnd };
  const share = async (format: ShareFormat) => {
    if (!card.current || !period) return;
    setBusy(format);
    setFailed(false);
    try {
      if ((await shareSummary(card.current, format, monthTitle(period, i18n.language))) === 'downloaded') toast(t('web.downloaded'));
    } catch {
      setFailed(true);
    } finally {
      setBusy(null);
    }
  };
  return (
    <FormScreen title={t('dashboard.share.title')} back={`/budgets/${budgetId}?month=${monthStart}`}>
      {ready && period && summary ? (
        <>
          <Text as="p" type="small" color="muted">
            {t('dashboard.share.intro')}
          </Text>
          <div className="overflow-hidden rounded-lg border">
            <SummaryCard ref={card} summary={summary} period={period} status={ready.status} today={today} currency={ready.currency} nameOf={nameOf} />
          </div>
          <ErrorBanner message={failed ? t('dashboard.share.failed') : null} />
          <Button label={t('dashboard.share.image')} loading={busy === 'image'} disabled={busy !== null} onClick={() => void share('image')} />
          <Button variant="secondary" label={t('dashboard.share.pdf')} loading={busy === 'pdf'} disabled={busy !== null} onClick={() => void share('pdf')} />
        </>
      ) : isPending || (ready && !month && online && !error) ? (
        <Loading />
      ) : (
        <Text color="muted">{t('dashboard.breakdown.unavailable')}</Text>
      )}
    </FormScreen>
  );
}
