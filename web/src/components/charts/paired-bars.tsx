import { cn } from '@/lib/cn';

/** Share of the widest bar, 0 to 1. Ratios only: no amount goes through a float for display. */
export const ratio = (value: string, max: bigint): number => {
  const v = BigInt(value);
  return max <= 0n || v <= 0n ? 0 : Number((v * 1000n) / max) / 1000;
};

export const largest = (values: readonly string[]): bigint => values.reduce((m, v) => (BigInt(v) > m ? BigInt(v) : m), 0n);

const width = (v: number) => ({ width: `${Math.round(v * 100)}%` });

/**
 * Planned as an outline above actual as a solid bar, so the two differ in shape and not in color
 * only. Hidden from screen readers: the amounts beside it are the text alternative.
 */
export function PairedBars({ planned, actual, over = false }: { planned: number; actual: number; over?: boolean }) {
  return (
    <span aria-hidden className="flex flex-col gap-0.5">
      <span className={cn('block h-[9px] rounded-full', planned > 0 && 'border-[1.5px] border-text-secondary')} style={width(planned)} />
      <span className={cn('block h-[9px] rounded-full', over ? 'bg-danger' : 'bg-primary')} style={width(actual)} />
    </span>
  );
}
