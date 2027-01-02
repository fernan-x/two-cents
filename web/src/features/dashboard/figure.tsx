import type { Figure as FigureId } from '@two-cents/shared/domain';
import { useTranslation } from 'react-i18next';

import { spokenAmount } from '@/components/amount';
import { Text } from '@/components/text';
import { cn } from '@/lib/cn';

import { useDash } from './context';
import { PanelLink } from './panel';

/** Two tiles per line, one when the text is large. */
export const TILES = 'grid grid-cols-[repeat(auto-fit,minmax(min(100%,8.5rem),1fr))] gap-x-4 gap-y-2';

/**
 * An amount that opens what it is made of (spec 005 FR-011). `label` is what is shown beside it;
 * `name` adds whose it is for screen readers, where the surrounding card is not visible.
 */
export function Figure({
  figure,
  label,
  spokenLabel,
  name,
  minor,
  layout = 'row',
  big = false,
}: {
  figure: FigureId;
  label: string;
  /** Replaces `label` for screen readers when it only makes sense in its row. */
  spokenLabel?: string;
  name?: string;
  minor: string;
  layout?: 'row' | 'tile';
  big?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const { d, money, toFigure } = useDash();
  return (
    <PanelLink
      to={toFigure(figure)}
      className={cn(
        'relative flex min-h-11 rounded-sm hover:bg-background-selected',
        layout === 'row' ? 'flex-wrap items-center justify-between gap-x-2' : 'flex-col justify-center',
      )}>
      {/* As in `Amount`: "euros" is heard where "€" is seen (WCAG 2.5.3 refuses that in an aria-label). */}
      <span className="sr-only">
        {t('dashboard.figures.a11y', {
          label: name ? `${label}, ${name}` : (spokenLabel ?? label),
          amount: spokenAmount(t, minor, d.currency, i18n.language),
        })}
      </span>
      <Text type="small" color="muted" aria-hidden>
        {label}
      </Text>
      {/* Never split over two lines: half an amount reads as another amount. */}
      <span aria-hidden className={cn('whitespace-nowrap tabular-nums', big ? 'text-[1.625rem]/[2.125rem] font-bold' : 'text-[1.0625rem]/6 font-semibold')}>{money(minor)}</span>
    </PanelLink>
  );
}
