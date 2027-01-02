import { Link } from 'react-router';

import { Text } from '@/components/text';

import { largest, PairedBars, ratio } from './paired-bars';

export interface MonthBar {
  key: string;
  /** "nov. 2026". */
  label: string;
  value: string;
  /** The amount(s) in text, shown above the bar. */
  text: string;
  /** Set to compare: drawn as an outline. */
  planned?: string;
  accessibilityLabel: string;
  to: string;
}

/** One horizontal bar per month, oldest first, each with its values in text. */
export function MonthBars({ rows }: { rows: readonly MonthBar[] }) {
  const max = largest(rows.flatMap((r) => [r.value, r.planned ?? '0']));
  return (
    <ul>
      {rows.map((r) => (
        <li key={r.key}>
          <Link to={r.to} aria-label={r.accessibilityLabel} className="flex min-h-11 flex-col justify-center gap-1 rounded-sm py-1 hover:bg-background-selected">
            <span className="flex flex-wrap justify-between gap-x-2">
              <Text type="small">{r.label}</Text>
              <Text type="small" color="muted" className="tabular-nums">
                {r.text}
              </Text>
            </span>
            {r.planned !== undefined ? (
              <PairedBars planned={ratio(r.planned, max)} actual={ratio(r.value, max)} />
            ) : (
              <span aria-hidden className="block h-[9px] rounded-full bg-primary" style={{ width: `${Math.round(ratio(r.value, max) * 100)}%` }} />
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
}
