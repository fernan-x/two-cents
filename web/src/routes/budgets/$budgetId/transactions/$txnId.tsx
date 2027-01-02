import { useTranslation } from 'react-i18next';
import { useOutletContext, useParams } from 'react-router';

import { ErrorBanner } from '@/components/form';
import { Loading } from '@/components/loading';
import { useClose } from '@/features/dashboard/panel';
import { TransactionPanel } from '@/features/tracking/transaction-panel';
import { ResponsivePanel } from '@/layout/responsive-panel';

import type { TransactionsOutlet } from '../months/$monthStart/transactions';

/** One transaction, beside the month's list. */
export default function Transaction() {
  const { t } = useTranslation();
  const txnId = useParams().txnId!;
  const { budgetId, monthStart, month, rows } = useOutletContext<TransactionsOutlet>();
  const close = useClose(`/budgets/${budgetId}/months/${monthStart}/transactions`);
  const row = rows?.find((r) => r.id === txnId);
  return <TransactionPanel key={txnId} {...{ budgetId, monthStart, month, close }} row={row && !row.private ? row : undefined} missing={<MissingPanel close={close} loading={!rows} title={t('tracking.detail.title')} message={t('errors.NOT_FOUND')} />} />;
}

function MissingPanel({ close, loading, title, message }: { close: () => void; loading: boolean; title: string; message: string }) {
  return (
    <ResponsivePanel open onClose={close} title={title} desktop="beside">
      {loading ? <Loading /> : <ErrorBanner message={message} />}
    </ResponsivePanel>
  );
}
