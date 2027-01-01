import type { MonthDetail } from '@two-cents/shared/contracts';
import { useTranslation } from 'react-i18next';

import { Amount } from '@/components/amount';
import { Text } from '@/components/text';
import { PanelLink } from '@/features/dashboard/panel';
import { memberName } from '@/features/planning/plan-sections';
import { cn } from '@/lib/cn';

import type { LocalTransaction } from './local-transaction';
import { StateBadge, SyncBadge } from './tracking-cards';

/** One transaction in a list (spec 004 US5): label, amount, line or "Non affectée", payer, planned or not, sync state. */
export function TransactionRow({ row, month, to, current = false }: { row: LocalTransaction; month: MonthDetail; /** Opens its details beside the list. */ to?: string; current?: boolean }) {
  const { t } = useTranslation();
  const frame = 'flex min-h-11 w-full items-center gap-3 border-t py-2 text-left';
  if (row.private)
    return (
      <li className={frame}>
        <Text color="muted">
          {t('tracking.private')} · {memberName(t, month, row.ownerMembershipId)}
        </Text>
      </li>
    );
  const lines = row.parts.map((p) => (p.lineId ? (month.lines.find((l) => l.id === p.lineId)?.label ?? '') : t('tracking.unassigned')));
  const detail = [
    lines.length ? lines.join(' + ') : t('tracking.unassigned'),
    row.payer.kind === 'joint' ? t('tracking.jointAccount') : memberName(t, month, row.payer.membershipId),
    row.isPlanned ? t('tracking.planned') : t('tracking.unplanned'),
  ].join(' · ');
  const content = (
    <>
      <span className="flex min-w-0 flex-1 flex-col items-start gap-0.5">
        <Text className="max-w-full break-words">{row.label}</Text>
        <Text type="small" color="muted">
          {detail}
        </Text>
        {row._pending ? <SyncBadge /> : null}
        {row.parts.some((p) => p.needsReview) ? <StateBadge icon="alert" tone="warning" label={t('tracking.needsReview')} /> : null}
        {row.origin === 'recurring' ? <StateBadge icon="repeat" tone="primary" label={t('tracking.recurringBadge')} /> : null}
      </span>
      <Amount minor={row.amountMinor} currency={row.currency} type="smallBold" />
    </>
  );
  if (!to) return <li className={frame}>{content}</li>;
  return (
    <li>
      <PanelLink to={to} aria-current={current || undefined} className={cn(frame, '-mx-2 w-auto rounded-sm px-2 hover:bg-background-selected', current && 'bg-background-selected')}>
        {content}
      </PanelLink>
    </li>
  );
}
