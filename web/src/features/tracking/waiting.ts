import type { FullTransactionView } from '@two-cents/shared/contracts';

import type { OutboxRecord } from '@/storage/db';

import type { ListData, LocalTransaction } from './local-transaction';
import type { CreateVars, DeleteVars, PatchVars } from './mutations';

export const byDateDesc = (a: LocalTransaction, b: LocalTransaction) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0);

const partsOf = (id: string, parts: CreateVars['body']['parts']): FullTransactionView['parts'] =>
  parts.map((p, i) => ({ id: `${id}-${i}`, lineId: p.lineId, subItemId: p.subItemId ?? null, amountMinor: p.amountMinor, needsReview: false }));

/** What the member typed, shown before the server confirms it (spec 004 FR-010). */
export function pendingRow(v: CreateVars, now = new Date().toISOString()): LocalTransaction {
  const row: FullTransactionView = {
    private: false,
    id: v.txnId,
    monthStart: v.monthStart,
    date: v.body.date,
    amountMinor: v.body.amountMinor,
    currency: v.currency,
    isRefund: v.body.amountMinor.startsWith('-'),
    label: v.body.label.trim(),
    payer: v.body.payer,
    paymentMethod: v.body.paymentMethod ?? (v.body.payer.kind === 'joint' ? 'joint_card' : 'personal_card'),
    isPlanned: v.body.isPlanned ?? v.body.parts.length > 0,
    isShared: v.body.isShared ?? false,
    note: v.body.note ?? null,
    parts: partsOf(v.txnId, v.body.parts),
    receipts: [],
    origin: v.body.origin,
    recurringRuleId: null,
    version: 1,
    createdAt: now,
    createdBy: null,
    updatedAt: now,
    updatedBy: null,
    can: { edit: true, delete: true },
  };
  return { ...row, _pending: true };
}

function patched(row: LocalTransaction, patch: PatchVars['body']): LocalTransaction {
  if (row.private) return row;
  const { expectedVersion, parts, ...body } = patch;
  return {
    ...row,
    ...body,
    version: expectedVersion,
    ...(body.amountMinor === undefined ? {} : { isRefund: body.amountMinor.startsWith('-') }),
    ...(parts === undefined ? {} : { parts: partsOf(row.id, parts) }),
    _pending: true,
  };
}

/**
 * The server's list with the unsent changes on top, computed when drawn: every tab shows the same.
 * A refused creation stays in the list, since the money was spent; a refused edit or deletion does
 * not hide what the server holds.
 */
export function withChanges(data: ListData, changes: readonly OutboxRecord[]): ListData {
  let rows = data.transactions;
  let waiting = rows.some((r) => r._pending);
  for (const c of changes) {
    const { txnId, monthStart } = c.payload as Partial<CreateVars>;
    if (monthStart !== data.monthStart) continue;
    const known = rows.some((r) => r.id === txnId);
    if (c.kind === 'create' && !known) rows = [pendingRow(c.payload as CreateVars), ...rows];
    else if (c.kind === 'patch' && known && c.state === 'waiting') rows = rows.map((r) => (r.id === txnId ? patched(r, (c.payload as PatchVars).body) : r));
    else if (c.kind === 'delete' && known && c.state === 'waiting') rows = rows.filter((r) => r.id !== (c.payload as DeleteVars).txnId);
    else continue;
    waiting = true;
  }
  if (rows === data.transactions && waiting === !!data.waiting) return data;
  return { ...data, transactions: [...rows].sort(byDateDesc), waiting };
}
