import { MAX_AMOUNT_MINOR, minorDigits, parseAmount } from '@two-cents/shared/domain';
import { useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { Icon } from '@/components/icon';
import { Text } from '@/components/text';
import { SwitchRow } from '@/components/ui/switch';
import { cn } from '@/lib/cn';

export type KeypadError = 'invalid' | 'tooLarge' | 'zero' | null;

/**
 * What the keypad holds, as exact minor units (Principle I): `"-2000"` for a 20 € refund. Null with
 * no error while empty; an error when the text cannot be an amount.
 */
export function readKeypad(text: string, currency: string, refund: boolean): { minor: string | null; error: KeypadError } {
  if (!text.trim()) return { minor: null, error: null };
  const value = parseAmount(text, currency);
  if (value === null) return { minor: null, error: 'invalid' };
  if (value > MAX_AMOUNT_MINOR) return { minor: null, error: 'tooLarge' };
  if (value === 0n) return { minor: null, error: 'zero' };
  return { minor: (refund ? -value : value).toString(), error: null };
}

/** Applies one key to the text; refuses what would exceed the currency's decimals. */
export function pressKey(text: string, key: string, separator: string, currency: string): string {
  if (key === 'del') return text.slice(0, -1);
  if (key === 'sep') {
    if (text.includes(separator) || minorDigits(currency) === 0) return text;
    return (text || '0') + separator;
  }
  const [, decimals] = text.split(separator);
  if (decimals !== undefined && decimals.length >= minorDigits(currency)) return text;
  if (text === '0') return key;
  if (text.replace(separator, '').length >= 9) return text;
  return text + key;
}

/** Text typed or pasted: `12,5` and `12.5` are the same amount; what cannot be one changes nothing. */
export function typeAmount(before: string, text: string, separator: string, currency: string): string {
  let next = '';
  for (const c of text.replace(/[\s\u202f\u00a0€$£]/g, '')) {
    const pressed = /\d/.test(c) ? pressKey(next, c, separator, currency) : c === ',' || c === '.' ? pressKey(next, 'sep', separator, currency) : null;
    if (pressed === null || (pressed === next && !(next === '0' && c === '0'))) return before;
    next = pressed;
  }
  return next;
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'sep', '0', 'del'];

/** The amount of the quick add (spec 004 R12): large keys for the thumb, or any keyboard. */
export function AmountKeypad({
  value,
  onChange,
  refund,
  onRefundChange,
  currency,
}: {
  value: string;
  onChange: (text: string) => void;
  refund: boolean;
  onRefundChange: (refund: boolean) => void;
  currency: string;
}) {
  const { t, i18n } = useTranslation();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const separator = i18n.language === 'en' ? '.' : ',';
  const { error } = readKeypad(value, currency, refund);
  const symbol = new Intl.NumberFormat(i18n.language === 'en' ? 'en-GB' : 'fr-FR', { style: 'currency', currency }).formatToParts(0).find((p) => p.type === 'currency')?.value;
  return (
    <div className="flex flex-col gap-2">
      <div
        className={cn(
          'flex items-baseline justify-center gap-2 rounded-md py-3 text-[2.75rem]/13 font-bold tabular-nums has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-primary-text',
          refund && 'text-success-text',
        )}>
        {refund ? <span aria-hidden>−</span> : null}
        <input
          ref={input}
          id={id}
          data-amount
          // The keys below replace the phone's own keyboard; a real keyboard works too.
          inputMode="none"
          autoComplete="off"
          aria-label={refund ? `${t('tracking.quickAdd.amount')}, ${t('tracking.refund')}` : t('tracking.quickAdd.amount')}
          aria-invalid={error ? true : undefined}
          aria-describedby={`${id}-error`}
          placeholder="0"
          value={value}
          onChange={(e) => onChange(typeAmount(value, e.target.value, separator, currency))}
          // Each digit has the same width.
          style={{ width: `${Math.max(1, value.length) + 0.3}ch` }}
          className="max-w-full min-w-0 bg-transparent text-right outline-none placeholder:text-muted-text"
        />
        <span aria-hidden>{symbol}</span>
      </div>
      <div id={`${id}-error`} role="alert" className="flex justify-center empty:hidden">
        {error ? (
          <span className="flex items-center gap-1 text-danger-text">
            <Icon name="alert" size={16} />
            <Text type="small" color="danger">
              {t(error === 'tooLarge' ? 'tracking.quickAdd.tooLarge' : error === 'zero' ? 'tracking.quickAdd.zero' : 'tracking.quickAdd.invalidAmount')}
            </Text>
          </span>
        ) : null}
      </div>
      <SwitchRow label={t('tracking.refund')} checked={refund} onChange={onRefundChange} />
      <div className="grid grid-cols-3 gap-2">
        {KEYS.map((key) => (
          <button
            key={key}
            type="button"
            aria-label={key === 'sep' ? t('tracking.quickAdd.keyComma') : key === 'del' ? t('tracking.quickAdd.keyDelete') : key}
            // The amount keeps the focus, so a keyboard can go on.
            onPointerDown={(e) => e.preventDefault()}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onChange(pressKey(value, key, separator, currency))}
            className="flex h-16 touch-manipulation items-center justify-center rounded-md bg-background-element text-[1.625rem]/8 font-semibold select-none hover:bg-background-selected active:bg-background-selected">
            {key === 'del' ? <Icon name="arrowL" size={24} /> : key === 'sep' ? separator : key}
          </button>
        ))}
      </div>
    </div>
  );
}
