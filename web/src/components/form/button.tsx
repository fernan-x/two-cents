import type { ButtonHTMLAttributes } from 'react';
import { Link } from 'react-router';

import { cn } from '@/lib/cn';
import { OPENED_HERE } from '@/lib/panel-state';

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'link';

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'min-h-13 rounded-md bg-primary text-on-primary hover:shadow-float',
  secondary: 'min-h-13 rounded-md border bg-background-element text-text hover:bg-background-selected',
  danger: 'min-h-13 rounded-md bg-danger-text text-background hover:shadow-float',
  link: 'min-h-11 rounded-sm text-primary-text hover:underline',
};
const base = (variant: ButtonVariant, className?: string) =>
  cn('inline-flex items-center justify-center gap-2 px-4 text-center text-[1.0625rem]/5 font-bold active:opacity-85', VARIANTS[variant], className);

export interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  label: string;
  variant?: ButtonVariant;
  loading?: boolean;
}

export function Button({ label, variant = 'primary', loading = false, disabled, className, type = 'button', ...rest }: ButtonProps) {
  return (
    <button type={type} disabled={disabled || loading} aria-busy={loading || undefined} className={base(variant, cn('disabled:opacity-60', className))} {...rest}>
      {loading ? <Spinner /> : null}
      {label}
    </button>
  );
}

/** A button that changes page: a real link, so it can be opened in another tab. */
export function ButtonLink({ label, to, variant = 'primary', panel, className, ...rest }: { label: string; to: string; variant?: ButtonVariant; /** Opens over this page. */ panel?: boolean; className?: string; replace?: boolean; onClick?: () => void; 'aria-label'?: string }) {
  return (
    <Link to={to} state={panel ? OPENED_HERE : undefined} className={base(variant, className)} {...rest}>
      {label}
    </Link>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <span aria-hidden className={cn('size-5 animate-spin rounded-full border-2 border-current border-t-transparent', className)} />;
}
