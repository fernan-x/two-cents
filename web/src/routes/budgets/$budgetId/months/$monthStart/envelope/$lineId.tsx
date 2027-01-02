import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';

import { ErrorBanner } from '@/components/form';
import { Text } from '@/components/text';
import { Card } from '@/components/ui';
import { formatMinor } from '@/features/budgets/format';
import { useClose } from '@/features/dashboard/panel';
import { EmptyNote } from '@/features/mascot/empty-note';
import { EnvelopeCard } from '@/features/tracking/tracking-cards';
import { TransactionRow } from '@/features/tracking/transaction-row';
import { useMonthTransactions, useTracking } from '@/features/tracking/use-tracking';
import { ResponsivePanel } from '@/layout/responsive-panel';

/** One envelope (spec 004 US2), beside the tracking: progress, sub-items, and its transactions newest first. */
export default function Envelope() {
  const { t, i18n } = useTranslation();
  const { budgetId, monthStart, lineId } = useParams() as { budgetId: string; monthStart: string; lineId: string };
  const close = useClose(`/budgets/${budgetId}/months/${monthStart}/tracking`);
  const { data, month } = useTracking(budgetId, monthStart);
  const list = useMonthTransactions(budgetId, monthStart);
  // The page behind says what is missing.
  if (!data || !month) return null;
  const line = data.lines.find((l) => l.lineId === lineId);
  const plan = month.lines.find((l) => l.id === lineId);
  const money = (minor: string) => formatMinor(minor, month.currency, i18n.language);
  const rows = (list.data?.transactions ?? []).filter((r) => !r.private && r.parts.some((p) => p.lineId === lineId));
  return (
    <ResponsivePanel open onClose={close} title={plan?.label ?? t('tracking.screen.envelopes')} desktop="beside">
      {!line || !plan ? <ErrorBanner message={t('errors.NOT_FOUND')} /> : null}
      {line?.envelope && plan ? <EnvelopeCard label={plan.label} line={line} currency={month.currency} /> : null}
      {line?.envelope?.subItems.length ? (
        <Card>
          <ul className="flex flex-col gap-2">
            {line.envelope.subItems.map((s) => (
              <li key={s.subItemId}>
                <Text>
                  {plan?.subItems.find((x) => x.id === s.subItemId)?.label} · {money(s.spent)}
                  {s.remaining !== null ? ` · ${t('tracking.screen.remaining', { amount: money(s.remaining) })}` : ''}
                </Text>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
      {line && plan ? (
        <>
          <Text as="h3" type="section">
            {t('tracking.list.title')}
          </Text>
          {rows.length === 0 ? (
            <EmptyNote budgetId={budgetId} text={t('tracking.list.empty')} />
          ) : (
            <Card className="py-2">
              <ul className="[&>li:first-child>*]:border-t-0">
                {rows.map((r) => (
                  <TransactionRow key={r.id} row={r} month={month} to={`/budgets/${budgetId}/transactions/${r.id}?monthStart=${monthStart}`} />
                ))}
              </ul>
            </Card>
          )}
        </>
      ) : null}
    </ResponsivePanel>
  );
}
