import type { LineView, MonthDetail } from '@two-cents/shared/contracts';
import { useTranslation } from 'react-i18next';

import { Amount } from '@/components/amount';
import { Icon } from '@/components/icon';
import { Text } from '@/components/text';
import { formatMinor } from '@/features/budgets/format';
import { PanelLink } from '@/features/dashboard/panel';
import { cn } from '@/lib/cn';

import { LineTitle } from './line-parts';
import { memberName } from './plan-sections';

/**
 * One budget line: label, savings badge, total and the per-member shares. Read-only lines show a
 * lock and open nothing (FR-018, viewers).
 */
export function LineRow({ line, detail, to, divider, highlight }: { line: LineView; detail: MonthDetail; /** Address of its form. */ to?: string; divider?: boolean; /** Shown as "À vérifier". */ highlight?: boolean }) {
  const { t, i18n } = useTranslation();
  const { currency } = detail;
  const shares = line.group === 'personal' ? [] : line.shares.filter((s) => s.amountMinor !== '0');
  const editable = line.editable && !!to;
  const className = cn('flex min-h-11 items-center gap-2 py-2', divider && 'border-t');
  const content = (
    <>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <LineTitle line={line} highlight={highlight} currency={currency} />
        {shares.length ? (
          <Text type="small" color="muted" className="line-clamp-2">
            {shares.map((s) => `${memberName(t, detail, s.membershipId)} ${formatMinor(s.amountMinor, currency, i18n.language)}`).join(' · ')}
          </Text>
        ) : null}
      </span>
      <Amount minor={line.totalMinor} currency={currency} className="font-semibold" />
      <Icon name={editable ? 'chevR' : 'lock'} size={16} className="shrink-0 text-muted-text" />
      {!editable ? <span className="sr-only">{line.ownerMembershipId ? t('planning.line.locked', { name: memberName(t, detail, line.ownerMembershipId) }) : t('planning.month.readOnly')}</span> : null}
    </>
  );
  return editable ? (
    <PanelLink to={to} className={cn(className, 'rounded-sm hover:bg-background-selected')}>
      {content}
    </PanelLink>
  ) : (
    <div className={className}>{content}</div>
  );
}
