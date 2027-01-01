import type { PrivateAggregateView } from '@two-cents/shared/contracts';
import { useTranslation } from 'react-i18next';

import { Amount } from '@/components/amount';
import { Icon } from '@/components/icon';
import { Text } from '@/components/text';
import { formatMinor } from '@/features/budgets/format';
import { cn } from '@/lib/cn';

/**
 * Another member's private lines, as one "Privé" amount (FR-019). No label, no detail, no action:
 * the server never sent them.
 */
export function PrivateRow({ aggregate, currency, divider }: { aggregate: PrivateAggregateView; currency: string; divider?: boolean }) {
  const { t, i18n } = useTranslation();
  return (
    <div className={cn('flex min-h-11 items-center gap-2 py-2', divider && 'border-t')}>
      <span className="sr-only">{t('planning.privacy.rowA11y', { count: aggregate.count, amount: formatMinor(aggregate.totalMinor, currency, i18n.language) })}</span>
      <span aria-hidden className="contents">
        <Icon name="lock" size={16} className="text-muted-text" />
        <Text type="row" className="flex-1">
          {t('planning.private')}
        </Text>
        <Amount minor={aggregate.totalMinor} currency={currency} type="row" />
      </span>
    </div>
  );
}
