import type { FullTransactionView, MonthDetail, TransactionPatch } from '@two-cents/shared/contracts';
import { type ReactNode, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import { apiBlob, ApiError } from '@/auth/api-client';
import { errorMessage } from '@/auth/error-message';
import { useDialogs } from '@/components/dialogs';
import { Button, ErrorBanner, Spinner, TextField } from '@/components/form';
import { Icon } from '@/components/icon';
import { Text } from '@/components/text';
import { Card } from '@/components/ui';
import { SwitchRow } from '@/components/ui/switch';
import { formatMinor } from '@/features/budgets/format';
import { AmountField, amountInputText, readAmount } from '@/features/planning/amount-field';
import { askConflict, staleCurrent } from '@/features/planning/conflict-dialog';
import { useIsOnline } from '@/features/planning/online';
import { otherName, ownedLabel, usableLines } from '@/features/planning/plan-sections';
import { ResponsivePanel } from '@/layout/responsive-panel';
import { useUnsavedGuard } from '@/layout/unsaved-guard';
import { onSubmit } from '@/lib/on-submit';
import { outbox } from '@/storage/outbox';

import { trackingApi } from './api';
import { newId } from './ids';
import { type PatchVars, recordChange, type ReceiptVars } from './mutations';
import { PhotoField } from './photo-field';
import { Chip, ChipRow } from './quick-add-form';
import { deleteLater } from './undo-bar';
import { useOutbox } from './use-outbox';

const MAX_PHOTOS = 3;
/** How long the form waits for the server's answer before leaving the edit to the outbox. */
const ANSWER_MS = 5000;

interface Place {
  budgetId: string;
  monthStart: string;
  month: MonthDetail;
  close: () => void;
}
interface PartDraft {
  lineId: string | null;
  subItemId: string | null;
  text: string;
}

/**
 * One transaction (spec 004 US5): edit it, split it across lines, add receipt photos, delete it with
 * 10 s to undo. It is kept as it was when opened: a partner's change neither replaces what is typed
 * nor is overwritten without asking.
 */
export function TransactionPanel({ row, missing, ...place }: Place & { row: FullTransactionView | undefined; /** Shown while it loads, or when there is none. */ missing: ReactNode }) {
  const [opened, setOpened] = useState(row);
  useEffect(() => setOpened((old) => old ?? row), [row]);
  const txn = opened ?? row;
  return txn ? <Editor {...place} txn={txn} receipts={(row ?? txn).receipts} /> : missing;
}

function Editor({ txn, receipts, budgetId, monthStart, month, close }: Place & { txn: FullTransactionView; /** As they are now. */ receipts: FullTransactionView['receipts'] }) {
  const { t, i18n } = useTranslation();
  const dialogs = useDialogs();
  const online = useIsOnline();
  const { currency } = txn;
  const money = (minor: string) => formatMinor(minor, currency, i18n.language);
  const typed = (minor: string) => amountInputText(minor.replace('-', ''), i18n.language);
  const base = { budgetId, monthStart, txnId: txn.id };

  const [label, setLabel] = useState(txn.label);
  const [amountText, setAmountText] = useState(() => typed(txn.amountMinor));
  const [refund, setRefund] = useState(txn.isRefund);
  const [note, setNote] = useState(txn.note ?? '');
  const [planned, setPlanned] = useState(txn.isPlanned);
  const [parts, setParts] = useState<PartDraft[]>(() =>
    txn.parts.length ? txn.parts.map((p) => ({ lineId: p.lineId, subItemId: p.subItemId, text: typed(p.amountMinor) })) : [{ lineId: null, subItemId: null, text: '' }],
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const values = JSON.stringify([label, amountText, refund, note, planned, parts]);
  const [before] = useState(values);
  const release = useUnsavedGuard(values !== before);

  const editable = txn.can.edit;
  const split = parts.length > 1;
  const signed = (minor: string) => (refund ? `-${minor}` : minor);
  const amount = readAmount(amountText, currency).minor;
  const partMinors = parts.map((p) => readAmount(p.text, currency).minor);
  const difference = split && amount !== null ? BigInt(amount) - partMinors.reduce((sum, m) => sum + BigInt(m ?? '0'), 0n) : 0n;
  const valid = !!amount && amount !== '0' && label.trim().length > 0 && difference === 0n && (!split || partMinors.every((m) => m !== null && m !== '0'));
  const offered = usableLines(month);
  const lines = [...offered, ...month.lines.filter((l) => !offered.includes(l) && txn.parts.some((p) => p.lineId === l.id))];
  /** Other people whose lines it is on. */
  const others = [...new Set(txn.parts.flatMap((p) => otherName(t, month, month.lines.find((l) => l.id === p.lineId)?.ownerMembershipId) ?? []))].join(', ');

  const body = (): TransactionPatch => {
    const [, oldAmount, oldRefund, , , oldParts] = JSON.parse(before) as [string, string, boolean, string, boolean, PartDraft[]];
    const amountsChanged = amountText !== oldAmount || refund !== oldRefund || JSON.stringify(parts) !== JSON.stringify(oldParts);
    return {
      expectedVersion: txn.version,
      ...(label.trim() !== txn.label ? { label: label.trim() } : {}),
      ...(note.trim() !== (txn.note ?? '') ? { note: note.trim() || null } : {}),
      ...(planned !== txn.isPlanned ? { isPlanned: planned } : {}),
      ...(amountsChanged
        ? {
            amountMinor: signed(amount!),
            parts: parts.flatMap((p, i) => (p.lineId === null && !split ? [] : [{ lineId: p.lineId, subItemId: p.subItemId, amountMinor: signed(split ? partMinors[i]! : amount!) }])),
          }
        : {}),
    };
  };
  const done = (message?: string) => {
    release();
    if (message) toast(message);
    close();
  };

  const save = async () => {
    if (!valid || saving) return;
    if (values === before) return done();
    setSaving(true);
    setError(null);
    try {
      let vars: PatchVars = { ...base, body: body() };
      const seq = await recordChange('patch', vars);
      for (;;) {
        // Offline, it is sent later; a refusal then waits under "À résoudre".
        const result = online ? await outbox.outcome(seq, ANSWER_MS) : 'waiting';
        if (typeof result === 'string') return done(t('web.saved'));
        const refusal = new ApiError(result.error!.code as ApiError['code'], result.error!.status, result.error!.details);
        const theirs = staleCurrent<FullTransactionView>(refusal);
        if (theirs && (await askConflict(dialogs, t, { theirs: `${theirs.label} ${money(theirs.amountMinor)}`, mine: `${label.trim()} ${money(signed(amount!))}` })) === 'mine') {
          vars = { ...vars, body: { ...vars.body, expectedVersion: theirs.version } };
          await outbox.retry(seq, vars);
          continue;
        }
        await outbox.discard(result);
        // What was typed is still here to be corrected.
        return theirs ? done() : setError(refusal);
      }
    } catch (e) {
      setError(e);
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!(await dialogs.confirm({ title: t('tracking.detail.deleteConfirm'), ...(others ? { body: t('planning.concerns', { name: others }) } : {}), confirm: t('tracking.detail.delete'), destructive: true }))) return;
    try {
      await deleteLater({ ...base, expectedVersion: txn.version });
      done();
    } catch (e) {
      setError(e);
    }
  };

  const change = (i: number, patch: Partial<PartDraft>) => setParts((all) => all.map((p, k) => (k === i ? { ...p, ...patch } : p)));
  return (
    <ResponsivePanel open onClose={close} title={txn.label} desktop="beside">
      <form noValidate onSubmit={onSubmit(() => void save())} className="flex flex-col gap-4">
        {!editable ? <Text color="muted">{t('tracking.detail.readOnly')}</Text> : null}
        <TextField label={t('tracking.quickAdd.label')} value={label} onChangeText={setLabel} disabled={!editable} maxLength={60} autoComplete="off" />
        <AmountField label={`${t('tracking.quickAdd.amount')} (${currency})`} currency={currency} value={amountText} disabled={!editable} onChange={setAmountText} />
        <div>
          <SwitchRow label={t('tracking.refund')} checked={refund} onChange={setRefund} disabled={!editable} />
          <SwitchRow label={t('tracking.planned')} checked={planned} onChange={setPlanned} disabled={!editable} />
        </div>

        <Card>
          {split || !editable ? (
            <Text as="h3" type="smallBold">
              {split ? t('tracking.detail.split') : t('tracking.quickAdd.line')}
            </Text>
          ) : null}
          {parts.map((p, i) => {
            const line = month.lines.find((l) => l.id === p.lineId);
            const title = split ? `${t('tracking.quickAdd.line')} ${i + 1}` : t('tracking.quickAdd.line');
            return (
              <div key={i} className="flex flex-col gap-3">
                {editable ? (
                  <ChipRow title={title}>
                    <Chip label={t('tracking.quickAdd.noLine')} selected={p.lineId === null} onClick={() => change(i, { lineId: null, subItemId: null })} />
                    {lines.map((l) => (
                      <Chip key={l.id} label={ownedLabel(t, month, l)} selected={p.lineId === l.id} onClick={() => p.lineId !== l.id && change(i, { lineId: l.id, subItemId: null })} />
                    ))}
                  </ChipRow>
                ) : (
                  <Text>{line ? ownedLabel(t, month, line) : t('tracking.unassigned')}</Text>
                )}
                {line?.subItems.length && editable ? (
                  <ChipRow title={t('tracking.quickAdd.subItem')}>
                    {line.subItems.map((s) => (
                      <Chip key={s.id} label={s.label} selected={p.subItemId === s.id} onClick={() => change(i, { subItemId: p.subItemId === s.id ? null : s.id })} />
                    ))}
                  </ChipRow>
                ) : null}
                {split ? (
                  <div className="flex items-end gap-2">
                    <div className="min-w-0 flex-1">
                      <AmountField label={`${t('tracking.quickAdd.amount')} ${i + 1}`} currency={currency} value={p.text} disabled={!editable} onChange={(text) => change(i, { text })} />
                    </div>
                    {editable ? (
                      <button type="button" aria-label={t('web.removePart', { number: i + 1 })} onClick={() => setParts((all) => all.filter((_, k) => k !== i))} className="flex size-13 shrink-0 items-center justify-center rounded-md hover:bg-background-selected">
                        <Icon name="trash" />
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            );
          })}
          {editable ? (
            <Button
              label={t('tracking.detail.addPart')}
              variant="secondary"
              onClick={() => setParts((all) => [...(all.length > 1 ? all : all.map((p) => ({ ...p, text: amountText }))), { lineId: null, subItemId: null, text: '' }])}
            />
          ) : null}
          <Text as="p" role="status" type="small" color="danger" className="empty:hidden">
            {split && difference !== 0n ? t('tracking.detail.difference', { amount: money(difference.toString()) }) : null}
          </Text>
        </Card>

        <label className="flex flex-col gap-1">
          <Text type="smallBold">{t('tracking.quickAdd.note')}</Text>
          <textarea value={note} disabled={!editable} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={2} className="min-h-16 rounded-md border border-text-secondary bg-background-element px-4 py-2 text-[1.0625rem]" />
        </label>
        <Receipts {...base} receipts={receipts} editable={editable} onError={setError} />

        {editable ? (
          <div className="flex flex-col gap-3 bg-background desktop:sticky desktop:-bottom-6 desktop:-mx-6 desktop:px-6 desktop:py-3">
            <ErrorBanner message={error ? errorMessage(t, error) : null} />
            <Button type="submit" label={t('tracking.quickAdd.save')} loading={saving} disabled={!valid} />
          </div>
        ) : null}
        {txn.can.delete ? <Button label={t('tracking.detail.delete')} variant="danger" disabled={saving} onClick={() => void remove()} /> : null}
      </form>
    </ResponsivePanel>
  );
}

/** Photos on the server, then those still waiting here. Added and removed at once, without "Enregistrer". */
function Receipts({ budgetId, monthStart, txnId, receipts, editable, onError }: { budgetId: string; monthStart: string; txnId: string; receipts: FullTransactionView['receipts']; editable: boolean; onError: (e: unknown) => void }) {
  const { t } = useTranslation();
  const waiting = useOutbox(budgetId).filter((r) => r.kind === 'receipt' && r.scope === txnId && !receipts.some((x) => x.id === (r.payload as ReceiptVars).receiptId));
  const photos = waiting.map((r) => (r.payload as ReceiptVars).jpeg);
  const room = MAX_PHOTOS - receipts.length;
  if (!receipts.length && !editable) return null;
  const changed = async (next: ArrayBuffer[]) => {
    try {
      for (const r of waiting) if (!next.includes((r.payload as ReceiptVars).jpeg)) await outbox.discard(r);
      for (const jpeg of next) if (!photos.includes(jpeg)) await recordChange('receipt', { budgetId, monthStart, txnId, receiptId: newId(), jpeg });
    } catch (e) {
      onError(e);
    }
  };
  return (
    <div className="flex flex-col gap-3">
      <Text as="h3" type="smallBold">
        {t('tracking.detail.receipts')}
      </Text>
      {receipts.length ? (
        <ul className="flex flex-wrap gap-3">
          {receipts.map((r, i) => (
            <li key={r.id}>
              <ReceiptPhoto path={trackingApi.receiptPath(budgetId, txnId, r.id)} number={i + 1} />
            </li>
          ))}
        </ul>
      ) : null}
      {editable && (room > 0 || photos.length > 0) ? <PhotoField photos={photos} max={Math.max(room, photos.length)} onChange={(next) => void changed(next)} /> : null}
    </div>
  );
}

/** Asked with the session, and never kept in the browser. Opens in full in another tab. */
function ReceiptPhoto({ path, number }: { path: string; number: number }) {
  const { t } = useTranslation();
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let mine: string | null = null;
    let gone = false;
    apiBlob(path).then(
      (blob) => {
        if (!gone) setUrl((mine = URL.createObjectURL(blob)));
      },
      () => !gone && setFailed(true),
    );
    return () => {
      gone = true;
      if (mine) URL.revokeObjectURL(mine);
    };
  }, [path]);
  const frame = 'flex h-32 w-24 items-center justify-center rounded-md border bg-background-element';
  if (!url)
    return (
      <span role="img" aria-label={t('web.photoNumber', { number })} className={frame}>
        {failed ? <Icon name="alert" className="text-muted-text" /> : <Spinner />}
      </span>
    );
  return (
    <a href={url} target="_blank" rel="noreferrer" aria-label={t('web.openPhoto', { number })}>
      <img src={url} alt="" className="h-32 w-24 rounded-md border object-cover" />
    </a>
  );
}
