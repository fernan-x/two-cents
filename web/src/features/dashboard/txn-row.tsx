import type { RecentTxn } from '@two-cents/shared/contracts';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { spokenAmount } from '@/components/amount';
import { Text } from '@/components/text';
import { formatDay } from '@/features/budgets/format';

import { useDash } from './context';

/** One transaction in a dashboard list, opening its details. */
export function TxnRow({ txn }: { txn: RecentTxn }) {
  const { t, i18n } = useTranslation();
  const { d, money, nameOf, lineName, toTransaction } = useDash();
  const detail = [
    formatDay(txn.date, i18n.language),
    txn.lineId ? lineName(txn.lineId) : t('tracking.unassigned'),
    txn.payer.kind === 'joint' ? t('tracking.jointAccount') : nameOf(txn.payer.membershipId),
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <Link
      to={toTransaction(txn.id)}
      className="relative flex min-h-11 flex-wrap items-center justify-between gap-x-2 rounded-sm hover:bg-background-selected">
      <span className="sr-only">{`${txn.label}, ${spokenAmount(t, txn.amountMinor, d.currency, i18n.language)}, ${detail}`}</span>
      <span aria-hidden className="flex min-w-24 flex-1 flex-col">
        <Text className="truncate">{txn.label}</Text>
        <Text type="small" color="muted">
          {detail}
        </Text>
      </span>
      <span aria-hidden className="font-semibold whitespace-nowrap tabular-nums">{money(txn.amountMinor)}</span>
    </Link>
  );
}
