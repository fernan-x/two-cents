import { minorDigits } from '@two-cents/shared/domain';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';

import { Text, type TextProps } from '@/components/text';
import { formatMinor } from '@/features/budgets/format';
import { cn } from '@/lib/cn';

/**
 * The single way to show an amount (constitution Principle V): exact minor units as a string,
 * possibly negative, formatted for the person's locale with tabular figures. Screen readers hear
 * the sign as a word ("moins 6,84 euros"), never a bare dash.
 */
export function Amount({
  minor,
  currency,
  className,
  ...rest
}: {
  /** Integer minor units as a string, e.g. "-684". */
  minor: string;
  currency: string;
} & Omit<TextProps, 'children'>) {
  const { t, i18n } = useTranslation();
  return (
    <Text className={cn('whitespace-nowrap tabular-nums', className)} {...rest}>
      <span aria-hidden>{formatMinor(minor, currency, i18n.language)}</span>
      <span className="sr-only">{spokenAmount(t, minor, currency, i18n.language)}</span>
    </Text>
  );
}

/** How a screen reader says an amount: "moins 6,84 euros". For controls that carry an amount in their label. */
export function spokenAmount(t: TFunction, minor: string, currency: string, language: string): string {
  const negative = minor.startsWith('-') && /[1-9]/.test(minor);
  const absolute = spoken(minor.replace(/^-/, ''), currency, language);
  return negative ? t('planning.amount.negative', { amount: absolute }) : absolute;
}

function spoken(minor: string, currency: string, language: string): string {
  const digits = minorDigits(currency);
  const padded = minor.padStart(digits + 1, '0');
  const major = digits > 0 ? `${padded.slice(0, -digits)}.${padded.slice(-digits)}` : padded;
  return new Intl.NumberFormat(language === 'en' ? 'en-GB' : 'fr-FR', {
    style: 'currency',
    currency,
    currencyDisplay: 'name',
  }).format(Number(major));
}
