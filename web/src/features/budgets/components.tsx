import type { MemberView, Role } from '@two-cents/shared/contracts';
import { type ReactNode, useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { Avatar } from '@/components/avatar';
import { Icon } from '@/components/icon';
import { Text } from '@/components/text';
import { Card as UiCard } from '@/components/ui';
import { cn } from '@/lib/cn';
import { OPENED_HERE } from '@/lib/panel-state';

import { formatMoney } from './format';
import { roleLabel } from './role-label';

/** A rounded group of rows; the shared card surface. */
export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <UiCard className={cn('gap-1', className)}>{children}</UiCard>;
}

export function SectionTitle({ children }: { children: string }) {
  return (
    <Text as="h2" type="smallBold" color="muted" className="mt-2 uppercase">
      {children}
    </Text>
  );
}

/** A single choice among a few, as real radio buttons: arrow keys move between them. */
export function Choices<T extends string>({
  label,
  options,
  value,
  onChange,
  disabled,
  showLabel = false,
}: {
  label: string;
  /** Writes the label above the choices; otherwise only screen readers hear it. */
  showLabel?: boolean;
  options: readonly { value: T; label: string; detail?: string; disabled?: boolean }[];
  value: T | null;
  onChange: (value: T) => void;
  disabled?: boolean;
}) {
  const name = useId();
  return (
    <fieldset disabled={disabled} className="flex flex-col gap-2">
      <legend className={showLabel ? 'mb-2 text-sm/5 font-bold' : 'sr-only'}>{label}</legend>
      {options.map((o) => (
        <label
          key={o.value}
          className={cn(
            'flex min-h-11 cursor-pointer items-center gap-2 rounded-md border-[1.5px] p-4 has-disabled:cursor-default has-disabled:opacity-60 has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary-text',
            value === o.value ? 'border-primary' : 'border-border',
          )}>
          <input type="radio" name={name} value={o.value} checked={value === o.value} disabled={o.disabled} onChange={() => onChange(o.value)} className="size-5 shrink-0 accent-primary outline-none" />
          <span className="flex min-w-0 flex-col gap-0.5">
            <Text type="smallBold">{o.label}</Text>
            {o.detail ? (
              <Text type="small" color="muted">
                {o.detail}
              </Text>
            ) : null}
          </span>
        </label>
      ))}
    </fieldset>
  );
}

export function RoleChoices({
  value,
  onChange,
  roles = ['member', 'admin', 'viewer'],
  label,
}: {
  label: string;
  value: Exclude<Role, 'owner'>;
  onChange: (role: Exclude<Role, 'owner'>) => void;
  roles?: Exclude<Role, 'owner'>[];
}) {
  const { t } = useTranslation();
  return <Choices label={label} value={value} onChange={onChange} options={roles.map((r) => ({ value: r, label: roleLabel(t, r), detail: t(`budgets.roleHelp.${r}`) }))} />;
}

/** − 28 + : the start day, 1 to 28 (spec 002 FR-001). Arrow keys work on the value. */
export function DayStepper({
  value,
  onChange,
  label,
  disabled,
  min = 1,
  max = 28,
  valueText,
}: {
  value: number;
  onChange: (day: number) => void;
  label: string;
  disabled?: boolean;
  min?: number;
  max?: number;
  /** Shown and read instead of the bare number: "19 h". */
  valueText?: string;
}) {
  const { t } = useTranslation();
  const set = (day: number) => {
    if (!disabled && day >= min && day <= max) onChange(day);
  };
  const button = 'inline-flex size-13 items-center justify-center rounded-md bg-background-selected text-[2rem] font-semibold disabled:opacity-40';
  return (
    <div className="flex flex-col gap-1">
      <Text type="smallBold">{label}</Text>
      <div className="flex items-center gap-4">
        <button type="button" tabIndex={-1} aria-label={t('budgets.new.decrease')} disabled={disabled || value <= min} onClick={() => set(value - 1)} className={button}>
          −
        </button>
        <span
          role="spinbutton"
          tabIndex={disabled ? -1 : 0}
          aria-label={label}
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuenow={value}
          aria-valuetext={valueText ?? t('budgets.new.startDayValue', { day: value })}
          aria-disabled={disabled || undefined}
          onKeyDown={(e) => {
            const next = { ArrowUp: value + 1, ArrowRight: value + 1, ArrowDown: value - 1, ArrowLeft: value - 1, Home: min, End: max }[e.key];
            if (next === undefined) return;
            e.preventDefault();
            set(next);
          }}
          className="min-w-12 rounded-sm text-center text-[2rem]/11 font-semibold tabular-nums">
          {valueText ?? value}
        </span>
        <button type="button" tabIndex={-1} aria-label={t('budgets.new.increase')} disabled={disabled || value >= max} onClick={() => set(value + 1)} className={button}>
          +
        </button>
      </div>
    </div>
  );
}

/** A person in the budget: avatar, name, role in words, and this month's income (visible to all, FR-025a). */
export function MemberRow({ member, to, current }: { member: MemberView; /** Opens the person beside the list. */ to?: string; current?: boolean }) {
  const { t, i18n } = useTranslation();
  const income = member.role === 'viewer' ? null : member.currentMonthIncome;
  const name = member.isMe ? `${member.displayName} (${t('budgets.me')})` : member.displayName;
  const incomeText = member.role === 'viewer' ? '' : income ? formatMoney(income, i18n.language) : t('budgets.home.noIncome');
  const content = (
    <>
      <span aria-hidden className="contents">
        <Avatar firstName={member.displayName} avatarKey={member.avatarKey} colorKey={member.colorKey} size={40} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <Text type="smallBold">{name}</Text>
        <Text type="small" color="muted">
          {roleLabel(t, member.role)}
          {incomeText ? ` · ${incomeText}` : ''}
        </Text>
      </span>
      {to ? <Icon name="chevR" className="text-muted-text" /> : null}
    </>
  );
  const className = 'flex min-h-11 items-center gap-4 rounded-sm py-2';
  return to ? (
    <Link to={to} state={OPENED_HERE} preventScrollReset aria-current={current || undefined} className={cn(className, '-mx-2 px-2 hover:bg-background-selected', current && 'bg-background-selected')}>
      {content}
    </Link>
  ) : (
    <div className={className}>{content}</div>
  );
}
