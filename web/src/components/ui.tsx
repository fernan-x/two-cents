/**
 * Nestly-style building blocks (Figma "Nestly – UI Screens"): white rounded cards with a soft
 * indigo shadow, tinted icon bubbles, thin progress bars and a dark hero card.
 */
import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from 'react';
import { Link } from 'react-router';

import { Icon, type IconName } from '@/components/icon';
import { Text, type TextColor } from '@/components/text';
import { cn } from '@/lib/cn';
import { OPENED_HERE } from '@/lib/panel-state';

/** Accent families of the palette; each has a strong color and a pale background. */
export type Tone = 'primary' | 'success' | 'warning' | 'danger' | 'info';

const BUBBLES: Record<Tone, string> = {
  primary: 'bg-tint text-primary',
  success: 'bg-success-background text-success',
  warning: 'bg-warning-background text-warning',
  danger: 'bg-danger-background text-danger',
  info: 'bg-info-background text-info',
};
const BARS: Record<Tone, string> = {
  primary: 'bg-primary',
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
  info: 'bg-info',
};

export function Card({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('flex flex-col gap-3 rounded-lg bg-background-element p-4 shadow-card', className)} {...rest} />;
}

/** A 40×40 rounded square holding an icon, tinted by tone. */
export function IconBubble({ icon, tone = 'primary', size = 40 }: { icon: IconName; tone?: Tone; size?: number }) {
  return (
    <span aria-hidden className={cn('inline-flex shrink-0 items-center justify-center rounded-md', BUBBLES[tone])} style={{ width: size, height: size }}>
      <Icon name={icon} size={Math.round(size / 2)} />
    </span>
  );
}

/** `value` from 0 to 1; clamped. Decorative: callers write the numbers in text. */
export function ProgressBar({ value, tone = 'primary', height = 6, onHero = false }: { value: number; tone?: Tone; height?: number; onHero?: boolean }) {
  return (
    <span aria-hidden className={cn('block w-full overflow-hidden rounded-full', onHero ? 'bg-on-hero/15' : 'bg-track')} style={{ height }}>
      <span className={cn('block h-full rounded-full', BARS[tone])} style={{ width: `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%` }} />
    </span>
  );
}

/** The dark summary card at the top of a screen: label, big figure, bar and a footer line. */
export function HeroCard({
  label,
  amount,
  amountSuffix,
  progress,
  footerStart,
  footerEnd,
}: {
  label: string;
  /** Usually an `<Amount>`. */
  amount: ReactNode;
  amountSuffix?: string;
  progress?: number;
  footerStart?: ReactNode;
  footerEnd?: ReactNode;
}) {
  return (
    <div className="relative flex flex-col gap-3 overflow-hidden rounded-xl bg-hero p-5 text-on-hero">
      <span aria-hidden className="absolute -top-15 -right-12 size-[170px] rounded-full bg-on-hero opacity-6" />
      <span className="text-[0.8125rem]/[1.125rem] font-medium text-on-hero/80">{label}</span>
      <span className="flex flex-wrap items-baseline gap-1.5">
        <span className="text-[2rem]/10 font-bold tracking-tight">{amount}</span>
        {amountSuffix ? <span className="text-sm/5 font-medium text-on-hero/70">{amountSuffix}</span> : null}
      </span>
      {progress != null ? <ProgressBar value={progress} height={10} onHero /> : null}
      {footerStart || footerEnd ? (
        <span className="flex justify-between gap-2 text-[0.8125rem]/[1.125rem]">
          <span className="font-semibold">{footerStart}</span>
          <span className="font-medium text-on-hero/80">{footerEnd}</span>
        </span>
      ) : null}
    </div>
  );
}

/** 44 px white circle button, used in headers (back, +, switch). */
export function CircleIconButton({
  icon,
  label,
  className,
  ...rest
}: { icon: IconName; label: string } & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label' | 'children'>) {
  return (
    <button
      type="button"
      aria-label={label}
      className={cn(
        'inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-background-element shadow-card transition-transform hover:bg-background-selected active:scale-95',
        className,
      )}
      {...rest}>
      <Icon name={icon} />
    </button>
  );
}

const actionClass =
  'inline-flex min-h-11 items-center rounded-sm px-1 text-[0.8125rem]/[1.125rem] font-semibold text-primary-text hover:underline';

/** "Your goals ........ See all" */
export function SectionHeader({ title, action, actionLabel, to, panel, onAction }: { title: string; action?: string; /** What the action is about, for screen readers. */ actionLabel?: string; to?: string; /** Opens over this page. */ panel?: boolean; onAction?: () => void }) {
  return (
    <div className="mt-2 flex items-center justify-between gap-2">
      <Text as="h2" type="section">
        {title}
      </Text>
      {action && to ? (
        <Link to={to} aria-label={actionLabel} state={panel ? OPENED_HERE : undefined} preventScrollReset={panel} className={actionClass}>
          {action}
        </Link>
      ) : action && onAction ? (
        <button type="button" onClick={onAction} className={actionClass}>
          {action}
        </button>
      ) : null}
    </div>
  );
}

/** A row inside a Card: bubble, title, optional detail, chevron. A link when it changes page, else a button. */
export function ListRow({
  icon,
  tone,
  title,
  detail,
  to,
  replace,
  onPress,
  divider,
}: {
  icon: IconName;
  tone?: Tone;
  title: string;
  detail?: string;
  to?: string;
  /** With `to`: takes the place of the current page in the history. */
  replace?: boolean;
  onPress?: () => void;
  divider?: boolean;
}) {
  const className = cn('flex min-h-11 w-full items-center gap-3 rounded-sm py-2 text-left hover:bg-background-selected', divider && 'border-t');
  const content = (
    <>
      <IconBubble icon={icon} tone={tone} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <Text type="row">{title}</Text>
        {detail ? (
          <Text type="detail" color="muted">
            {detail}
          </Text>
        ) : null}
      </span>
      <Icon name="chevR" className="text-muted-text" />
    </>
  );
  return to ? (
    <Link to={to} replace={replace} className={className}>
      {content}
    </Link>
  ) : (
    <button type="button" onClick={onPress} className={className}>
      {content}
    </button>
  );
}

/** A short status line led by an icon: "✓ Active", "● This device". */
export function IconLabel({ icon, label, color = 'text' }: { icon: IconName; label: string; color?: TextColor }) {
  return (
    <Text type="small" color={color} className="inline-flex items-center gap-1">
      <Icon name={icon} size={16} />
      {label}
    </Text>
  );
}
