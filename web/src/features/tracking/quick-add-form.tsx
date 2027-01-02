import type { LineView, PaymentMethod, TransactionCreate, TransactionHints } from '@two-cents/shared/contracts';
import { addDays, defaultMethod, mostUsedLines, type Payer, suggestLine, validatePayment } from '@two-cents/shared/domain';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button, TextField } from '@/components/form';
import { Icon } from '@/components/icon';
import { Text } from '@/components/text';
import { SwitchRow } from '@/components/ui/switch';
import { formatDay } from '@/features/budgets/format';
import { cn } from '@/lib/cn';
import { onSubmit } from '@/lib/on-submit';

import { AmountKeypad, readKeypad } from './amount-keypad';
import { PhotoField } from './photo-field';

export interface QuickAddMember {
  membershipId: string;
  displayName: string | null;
  formerMember?: boolean;
}
export interface QuickAddResult {
  body: TransactionCreate;
  /** Receipt photos, as JPEG, sent after the transaction (spec 004 R10). */
  photos: ArrayBuffer[];
}

const METHODS: PaymentMethod[] = ['personal_card', 'joint_card', 'meal_voucher', 'cash', 'transfer'];

export function methodsFor(payer: Payer): PaymentMethod[] {
  return METHODS.filter((m) => {
    try {
      validatePayment(payer, m);
      return true;
    } catch {
      return false;
    }
  });
}

/** A choice among a few; the chosen one has a check, not only a colour. */
export function Chip({ label, name, selected = false, onClick, badge }: { label: string; /** When the text is only a sign. */ name?: string; selected?: boolean; onClick: () => void; badge?: string }) {
  return (
    <button
      type="button"
      aria-pressed={name ? undefined : selected}
      aria-label={name}
      onClick={onClick}
      className={cn(
        'inline-flex min-h-11 max-w-full items-center gap-1 rounded-full border px-4 text-sm/5',
        selected ? 'border-primary bg-primary font-bold text-on-primary' : 'bg-background-element hover:bg-background-selected',
      )}>
      {selected ? <Icon name="check" size={14} /> : null}
      <span className="truncate">{label}</span>
      {badge ? <span className={cn('shrink-0', !selected && 'text-primary-text')}>· {badge}</span> : null}
    </button>
  );
}

export function ChipRow({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={title} className="flex flex-col gap-2">
      <Text type="smallBold" color="muted" aria-hidden>
        {title}
      </Text>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

/**
 * Quick add (spec 004 US1, US4): the amount first, then a label and a line. Everything else has a
 * default (today, me, my usual payment method) and can be changed in place. Enter goes on, then
 * saves, from any field but the note.
 */
export function QuickAddForm({
  currency,
  me,
  members,
  lines,
  hints,
  today,
  onSave,
  onDateChange,
  onTyping,
}: {
  currency: string;
  me: string;
  members: readonly QuickAddMember[];
  lines: readonly LineView[];
  hints: TransactionHints | undefined;
  today: string;
  onSave: (result: QuickAddResult) => void;
  /** The lines shown belong to the date's month: the parent loads them when the date changes. */
  onDateChange?: (date: string) => void;
  /** Whether something typed would be lost by leaving. */
  onTyping?: (typing: boolean) => void;
}) {
  const { t, i18n } = useTranslation();
  const form = useRef<HTMLFormElement>(null);
  const [step, setStep] = useState<'amount' | 'details'>('amount');
  const [text, setText] = useState('');
  const [refund, setRefund] = useState(false);
  const [label, setLabel] = useState('');
  const [lineId, setLineId] = useState<string | null>(null);
  const [lineTouched, setLineTouched] = useState(false);
  const [subItemId, setSubItemId] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [date, setDate] = useState(today);
  const [chosenPayer, setPayer] = useState<Payer | null>(null);
  const [method, setMethod] = useState<PaymentMethod | null>(null);
  const [planned, setPlanned] = useState<boolean | null>(null);
  const [shared, setShared] = useState(false);
  const [note, setNote] = useState('');
  const [photos, setPhotos] = useState<ArrayBuffer[]>([]);

  // Each step starts on its first field.
  useEffect(() => form.current?.querySelector<HTMLInputElement>('input')?.focus(), [step]);

  const typing = text !== '' || label !== '' || note !== '' || photos.length > 0;
  useEffect(() => onTyping?.(typing), [typing, onTyping]);

  const amount = readKeypad(text, currency, refund);
  // Mine and the shared ones are proposed and suggested. Other people's come last, when all are asked
  // for: typing "Sport" must never put my expense on someone else's line (spec 008 FR-012).
  const usable = useMemo(() => lines.filter((l) => l.group !== 'personal' || l.ownerMembershipId === me), [lines, me]);
  const ownerOf = (l: LineView) => members.find((m) => m.membershipId === l.ownerMembershipId && !m.formerMember);
  const all = [...usable, ...lines.filter((l) => !usable.includes(l) && ownerOf(l))];
  const refs = useMemo(() => usable.map((l) => ({ id: l.id, seriesId: l.seriesId, group: l.group, ownerMembershipId: l.ownerMembershipId })), [usable]);
  const suggested = useMemo(() => (hints ? suggestLine(label, hints.labels, refs) : null), [hints, label, refs]);
  const selectedLineId = lineTouched ? lineId : suggested;
  const chipIds = useMemo(() => {
    const top = mostUsedLines(hints?.mostUsed ?? [], refs, me);
    return suggested && !top.includes(suggested) ? [suggested, ...top.slice(0, 5)] : top;
  }, [hints, refs, me, suggested]);
  const line = all.find((l) => l.id === selectedLineId) ?? null;
  // Whose line it is pays, until someone is chosen (spec 008 FR-011).
  const payer: Payer = chosenPayer ?? { kind: 'member', membershipId: line?.ownerMembershipId ?? me };
  const effectiveMethod = method && methodsFor(payer).includes(method) ? method : defaultMethod(payer, hints?.lastMethodByPayer ?? []);
  const canSave = amount.minor !== null && label.trim().length > 0;

  const changeDate = (next: string) => {
    setDate(next);
    setLineTouched(false);
    setLineId(null);
    setSubItemId(null);
    onDateChange?.(next);
  };
  const chooseLine = (id: string | null) => {
    setLineTouched(true);
    setLineId(id);
    setSubItemId(null);
  };

  const submit = () => {
    if (!amount.minor) return;
    if (step === 'amount') return setStep('details');
    if (!canSave) return;
    onSave({
      body: {
        date,
        amountMinor: amount.minor,
        label: label.trim(),
        payer,
        paymentMethod: effectiveMethod,
        parts: line ? [{ lineId: line.id, subItemId, amountMinor: amount.minor }] : [],
        ...(planned !== null ? { isPlanned: planned } : {}),
        ...(line ? {} : { isShared: shared }),
        note: note.trim() ? note.trim() : null,
        origin: 'quick_add',
        ...(suggested ? { suggestion: selectedLineId === suggested ? ('kept' as const) : ('changed' as const) } : {}),
      },
      photos,
    });
  };

  const nameOf = (m: QuickAddMember) => m.displayName ?? t('planning.history.someone');
  const nameOfLine = (id: string) => {
    const l = all.find((x) => x.id === id);
    if (!l) return '';
    const owner = l.ownerMembershipId && l.ownerMembershipId !== me ? ownerOf(l) : undefined;
    return owner ? t('planning.ownedLabel', { label: l.label, name: nameOf(owner) }) : l.label;
  };
  return (
    <form ref={form} noValidate onSubmit={onSubmit(submit)} className="flex flex-col gap-4">
      {step === 'amount' ? (
        <>
          <AmountKeypad value={text} onChange={setText} refund={refund} onRefundChange={setRefund} currency={currency} />
          <Button type="submit" label={t('common.continue')} disabled={amount.minor === null} />
        </>
      ) : (
        <>
          <button
            type="button"
            aria-label={`${t('web.changeAmount')}, ${refund ? '−' : ''}${text}`}
            onClick={() => setStep('amount')}
            className={cn('min-h-11 self-center rounded-sm px-4 text-[2rem]/10 font-bold tabular-nums hover:bg-background-selected', refund && 'text-success-text')}>
            {refund ? '−' : ''}
            {text}
          </button>
          <TextField label={t('tracking.quickAdd.label')} placeholder={t('tracking.quickAdd.labelPlaceholder')} value={label} onChangeText={setLabel} maxLength={60} autoComplete="off" enterKeyHint="done" />

          <ChipRow title={t('tracking.quickAdd.line')}>
            {(showAll ? all.map((l) => l.id) : chipIds).map((id) => (
              <Chip
                key={id}
                label={nameOfLine(id)}
                badge={id === suggested ? t('tracking.quickAdd.suggested') : undefined}
                selected={selectedLineId === id}
                onClick={() => chooseLine(id)}
              />
            ))}
            <Chip label={t('tracking.quickAdd.noLine')} selected={selectedLineId === null} onClick={() => chooseLine(null)} />
            {!showAll && chipIds.length < all.length ? <Chip label={t('tracking.quickAdd.allLines')} onClick={() => setShowAll(true)} /> : null}
          </ChipRow>

          {line && line.subItems.length > 0 ? (
            <ChipRow title={t('tracking.quickAdd.subItem')}>
              {line.subItems.map((s) => (
                <Chip key={s.id} label={s.label} selected={subItemId === s.id} onClick={() => setSubItemId(subItemId === s.id ? null : s.id)} />
              ))}
            </ChipRow>
          ) : null}

          <ChipRow title={t('tracking.quickAdd.date')}>
            <Chip label="‹" name={t('web.previousDay')} onClick={() => changeDate(addDays(date, -1))} />
            <span role="status" className="min-w-30 text-center">
              {date === today ? t('tracking.quickAdd.today') : formatDay(date, i18n.language)}
            </span>
            <Chip label="›" name={t('web.nextDay')} onClick={() => changeDate(addDays(date, 1))} />
          </ChipRow>

          <ChipRow title={t('tracking.quickAdd.payer')}>
            {members.map((m) => (
              <Chip
                key={m.membershipId}
                label={nameOf(m)}
                selected={payer.kind === 'member' && payer.membershipId === m.membershipId}
                onClick={() => setPayer({ kind: 'member', membershipId: m.membershipId })}
              />
            ))}
            <Chip label={t('tracking.jointAccount')} selected={payer.kind === 'joint'} onClick={() => setPayer({ kind: 'joint' })} />
          </ChipRow>

          <ChipRow title={t('tracking.quickAdd.method')}>
            {methodsFor(payer).map((m) => (
              <Chip key={m} label={t(`tracking.methods.${m}`)} selected={effectiveMethod === m} onClick={() => setMethod(m)} />
            ))}
          </ChipRow>

          <div>
            <SwitchRow label={t('tracking.planned')} checked={planned ?? line !== null} onChange={setPlanned} />
            {line === null ? <SwitchRow label={t('tracking.forHousehold')} checked={shared} onChange={setShared} /> : null}
          </div>

          <label className="flex flex-col gap-1">
            <Text type="smallBold">{t('tracking.quickAdd.note')}</Text>
            <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={2} className="min-h-16 rounded-md border border-text-secondary bg-background-element px-4 py-2 text-[1.0625rem]" />
          </label>
          <PhotoField photos={photos} max={3} onChange={setPhotos} />
          <div className="sticky -bottom-6 -mx-6 -mb-6 flex flex-col bg-background px-6 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
            <Button type="submit" label={t('tracking.quickAdd.save')} disabled={!canSave} />
          </div>
        </>
      )}
    </form>
  );
}
