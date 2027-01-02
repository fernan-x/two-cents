import type { LineView } from '@two-cents/shared/contracts';
import { useTranslation } from 'react-i18next';

import { Icon } from '@/components/icon';
import { Text } from '@/components/text';
import { formatMinor } from '@/features/budgets/format';

import { formulaHint } from './formula-input';

/** A line's label, badge and remarks. */
export function LineTitle({ line, highlight, currency }: { line: LineView; highlight?: boolean; currency: string }) {
  const { t, i18n } = useTranslation();
  return (
    <span className="flex min-w-0 flex-col items-start gap-0.5">
      <span className="flex flex-wrap items-center gap-1">
        <Text type="row" className="line-clamp-2 break-words">
          {line.label}
        </Text>
        {line.kind === 'savings' ? (
          <Text type="small" className="rounded-full bg-success-background px-2">
            {t('planning.kinds.savings')}
          </Text>
        ) : null}
      </span>
      {line.formula ? (
        <Text type="small" color="muted">
          {formulaHint(t, line.formula, currency, i18n.language)}
        </Text>
      ) : null}
      {line.isException && line.usualTotalMinor ? (
        <Text type="small" color="muted">
          {t('planning.exception', { amount: formatMinor(line.usualTotalMinor, currency, i18n.language) })}
        </Text>
      ) : null}
      {line.needsReview || highlight ? (
        <span className="flex items-center gap-1">
          <Icon name="alert" size={14} className="text-warning" />
          <Text type="smallBold">{t('planning.month.needsReview')}</Text>
        </span>
      ) : null}
      {line.needsIncome ? (
        <span className="flex items-center gap-1">
          <Icon name="info" size={14} className="text-muted-text" />
          <Text type="small">{t('planning.month.needsIncome')}</Text>
        </span>
      ) : null}
    </span>
  );
}

/** Up and down, while ordering lines. */
export function MoveButtons({ label, first, last, disabled, onMove }: { label: string; first: boolean; last: boolean; disabled: boolean; onMove: (delta: -1 | 1) => void }) {
  const { t } = useTranslation();
  const className = 'inline-flex size-11 shrink-0 items-center justify-center rounded-full text-primary-text hover:bg-background-selected aria-disabled:opacity-30';
  // Still focusable at the ends, so a line can be moved several times with the keyboard.
  const button = (delta: -1 | 1, off: boolean) => (
    <button type="button" aria-disabled={off} aria-label={t(delta < 0 ? 'planning.month.moveUp' : 'planning.month.moveDown', { label })} onClick={() => !off && onMove(delta)} className={className}>
      <Icon name={delta < 0 ? 'chevU' : 'chevD'} />
    </button>
  );
  return (
    <span className="flex shrink-0">
      {button(-1, first || disabled)}
      {button(1, last || disabled)}
    </span>
  );
}
