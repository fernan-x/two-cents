import type { QueryClient } from '@tanstack/react-query';
import type { HabitsView, TransactionCreate, TransactionPatch, TransactionView } from '@two-cents/shared/contracts';

import { dashboardKeys } from '@/features/dashboard/query-keys';
import { habitsApi } from '@/features/habits/api';
import { habitsKeys } from '@/features/habits/query-keys';
import type { OutboxRecord } from '@/storage/db';
import { outbox } from '@/storage/outbox';

import { trackingApi } from './api';
import type { ListData } from './local-transaction';
import { trackingKeys } from './query-keys';
import { byDateDesc } from './waiting';

interface Base {
  budgetId: string;
  /** The month the app expects; the server decides from the date (FR-002). */
  monthStart: string;
  txnId: string;
}
export interface CreateVars extends Base {
  body: TransactionCreate;
  currency: string;
}
export interface PatchVars extends Base {
  body: TransactionPatch;
}
export interface DeleteVars extends Base {
  expectedVersion: number;
}
export interface ReceiptVars extends Base {
  receiptId: string;
  /** Bytes rather than a Blob: some browsers cannot store a Blob in private windows. */
  jpeg: ArrayBuffer;
}
export interface PaidAsPlannedVars extends Base {
  lineId: string;
}
/** Spec 006: a day confirmed as "nothing spent". */
export interface NothingSpentVars {
  budgetId: string;
  day: string;
}
export interface Changes {
  create: CreateVars;
  patch: PatchVars;
  delete: DeleteVars;
  receipt: ReceiptVars;
  paidAsPlanned: PaidAsPlannedVars;
  nothingSpent: NothingSpentVars;
}

/**
 * Records a change in the outbox; it is sent from there. Everything about one transaction (or one
 * day) is sent in order: create, edit, delete.
 */
export function recordChange<K extends keyof Changes>(kind: K, vars: Changes[K]): Promise<void> {
  const scope = 'txnId' in vars ? vars.txnId : `${vars.budgetId}/${vars.day}`;
  return outbox.add({ kind, budgetId: vars.budgetId, scope, payload: vars });
}

/** What the server answered, shown in every tab. */
export type Sent =
  | { type: 'transaction'; budgetId: string; monthStart: string; view: TransactionView }
  | { type: 'deleted'; budgetId: string; monthStart: string; txnId: string }
  | { type: 'habits'; budgetId: string; view: HabitsView };

export async function sendChange(record: OutboxRecord): Promise<Sent | undefined> {
  const shown = (v: Base, view: TransactionView): Sent => ({ type: 'transaction', budgetId: v.budgetId, monthStart: v.monthStart, view });
  switch (record.kind) {
    case 'create': {
      const v = record.payload as CreateVars;
      return shown(v, await trackingApi.putTransaction(v.budgetId, v.txnId, v.body));
    }
    case 'patch': {
      const v = record.payload as PatchVars;
      return shown(v, await trackingApi.patchTransaction(v.budgetId, v.txnId, v.body));
    }
    case 'delete': {
      const v = record.payload as DeleteVars;
      await trackingApi.deleteTransaction(v.budgetId, v.txnId, v.expectedVersion);
      return { type: 'deleted', budgetId: v.budgetId, monthStart: v.monthStart, txnId: v.txnId };
    }
    case 'receipt': {
      const v = record.payload as ReceiptVars;
      await trackingApi.putReceipt(v.budgetId, v.txnId, v.receiptId, new Blob([v.jpeg], { type: 'image/jpeg' }));
      return undefined;
    }
    case 'paidAsPlanned': {
      const v = record.payload as PaidAsPlannedVars;
      return shown(v, await trackingApi.paidAsPlanned(v.budgetId, v.monthStart, v.lineId, v.txnId));
    }
    case 'nothingSpent': {
      const v = record.payload as NothingSpentVars;
      return { type: 'habits', budgetId: v.budgetId, view: await habitsApi.confirmDay(v.budgetId, v.day) };
    }
  }
}

/** Puts the server's answer on screen before the change stops being shown as waiting: no row blinks. */
export async function applySent(client: QueryClient, sent: Sent): Promise<void> {
  if (sent.type === 'habits') return void client.setQueryData(habitsKeys.view(sent.budgetId), sent.view);
  const id = sent.type === 'deleted' ? sent.txnId : sent.view.id;
  const target = sent.type === 'deleted' ? null : sent.view.monthStart;
  for (const start of new Set([sent.monthStart, target ?? sent.monthStart])) {
    const queryKey = trackingKeys.transactions(sent.budgetId, start);
    // An answer already on its way may predate this change.
    await client.cancelQueries({ queryKey });
    client.setQueryData<ListData>(queryKey, (data) => {
      if (!data) return data;
      const others = data.transactions.filter((r) => r.id !== id);
      return { ...data, transactions: sent.type === 'transaction' && start === target ? [sent.view, ...others].sort(byDateDesc) : others };
    });
  }
}

export function settle(client: QueryClient, budgetIds: readonly string[]): void {
  for (const id of budgetIds)
    for (const queryKey of [trackingKeys.all(id), dashboardKeys.all(id), habitsKeys.view(id)]) void client.invalidateQueries({ queryKey });
}
