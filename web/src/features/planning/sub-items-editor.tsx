import { useTranslation } from 'react-i18next';

import { Button, TextField } from '@/components/form';
import { Icon } from '@/components/icon';
import { Text } from '@/components/text';
import { formatMinor } from '@/features/budgets/format';

import { AmountField, readAmount } from './amount-field';

export interface SubItemInputValue {
  key: string;
  label: string;
  amount: string;
}

/** Remaining amount, or how much the sub-items exceed the total (FR-015); null when unreadable. */
export function subItemsBalance(items: readonly SubItemInputValue[], totalMinor: string | null, currency: string) {
  if (totalMinor === null) return null;
  let sum = 0n;
  for (const item of items) {
    if (!item.amount.trim()) continue;
    const read = readAmount(item.amount, currency);
    if (read.minor === null) return null;
    sum += BigInt(read.minor);
  }
  return BigInt(totalMinor) - sum;
}

/** Sub-items of an envelope (FR-015): a label and an optional amount each. */
export function SubItemsEditor({ items, onChange, totalMinor, currency }: { items: SubItemInputValue[]; onChange: (items: SubItemInputValue[]) => void; totalMinor: string | null; currency: string }) {
  const { t, i18n } = useTranslation();
  const balance = subItemsBalance(items, totalMinor, currency);
  const set = (index: number, patch: Partial<SubItemInputValue>) => onChange(items.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  const money = (v: bigint) => formatMinor(v.toString(), currency, i18n.language);
  return (
    <div role="group" aria-label={t('planning.envelope.subItems')} className="flex flex-col gap-2">
      <Text type="smallBold" aria-hidden>
        {t('planning.envelope.subItems')}
      </Text>
      {items.map((item, index) => (
        <div key={item.key} className="flex items-center gap-2">
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <TextField label={t('planning.envelope.subItemLabel', { index: index + 1 })} value={item.label} onChangeText={(label) => set(index, { label })} maxLength={40} autoComplete="off" />
            <AmountField label={t('planning.envelope.subItemAmount', { currency })} currency={currency} value={item.amount} onChange={(amount) => set(index, { amount })} />
          </div>
          <button
            type="button"
            aria-label={t('planning.envelope.removeSubItem', { label: item.label || t('planning.envelope.subItemLabel', { index: index + 1 }) })}
            onClick={() => onChange(items.filter((_, i) => i !== index))}
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted-text hover:bg-background-selected">
            <Icon name="trash" size={18} />
          </button>
        </div>
      ))}
      <Button variant="secondary" label={t('planning.envelope.addSubItem')} onClick={() => onChange([...items, { key: crypto.randomUUID(), label: '', amount: '' }])} />
      <Text as="p" aria-live="polite" type="smallBold" className="empty:hidden">
        {balance !== null && items.some((i) => i.amount.trim()) ? t(balance >= 0n ? 'planning.envelope.remaining' : 'planning.envelope.exceed', { amount: money(balance >= 0n ? balance : -balance) }) : null}
      </Text>
    </div>
  );
}
