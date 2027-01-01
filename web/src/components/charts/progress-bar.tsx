import type { ReactNode } from 'react';
import { Link } from 'react-router';

import { Text } from '@/components/text';
import { ProgressBar, type Tone } from '@/components/ui';

/** A labelled progress bar. The bar itself is decoration; everything it shows is also written. */
export function LabelledProgress({
  title,
  permille,
  percent,
  detail,
  end,
  state,
  tone,
  badge,
  to,
}: {
  title: string;
  permille: number;
  /** "84 %", already formatted. */
  percent: string;
  /** "336,00 € dépensés sur 400,00 €". */
  detail: string;
  /** "Reste 64,00 €", at the end of the line. */
  end?: string;
  /** The warning in words, also shown by `badge`. */
  state?: string;
  tone: Tone;
  badge?: ReactNode;
  to?: string;
}) {
  const label = [title, percent, detail, state ?? end].filter(Boolean).join(', ');
  const content = (
    <>
      <span className="flex flex-wrap items-center justify-between gap-2">
        <Text type="smallBold">{title}</Text>
        {badge ?? (end ? <Text type="small">{end}</Text> : null)}
      </span>
      <ProgressBar value={permille / 1000} tone={tone} height={8} />
      <Text type="small" color="muted">
        {detail}
      </Text>
    </>
  );
  const className = 'flex min-h-11 flex-col justify-center gap-1 rounded-sm';
  return to ? (
    <Link to={to} aria-label={label} className={`${className} hover:bg-background-selected`}>
      {content}
    </Link>
  ) : (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.min(100, Math.max(0, Math.round(permille / 10)))}
      className={className}>
      {content}
    </div>
  );
}
