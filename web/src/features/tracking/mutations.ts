import type { QueryClient } from '@tanstack/react-query';
import type { HabitsView, TransactionCreate, TransactionPatch, TransactionView } from '@two-cents/shared/contracts';

import { dashboardKeys } from '@/features/dashboard/query-keys';
import { habitsApi } from '@/features/habits/api';
import { checkedIn } from '@/features/habits/check-in';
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
export function recordChange<K extends keyof Changes>(kind: K, vars: Changes[K], options: { sendAfter?: number } = {}): Promise<number> {
  const scope = 'txnId' in vars ? vars.txnId : `${vars.budgetId}/${vars.day}`;
  return outbox.add({ kind, budgetId: vars.budgetId, scope, payload: vars, ...options });
}

/** Versions that our own edits made, by transaction. */
const ours = new Map<string, number>();
const versionKey = (txnId: string, version: number) => `${txnId}/${version}`;
/** The version to expect, knowing our own edits: only someone else's change is a conflict. */
function current(txnId: string, version: number): number {
  for (let next = ours.get(versionKey(txnId, version)); next !== undefined; next = ours.get(versionKey(txnId, version))) version = next;
  return version;
}

/** What the server answered, shown in every tab. */
export type Sent =
  | { type: 'transaction'; budgetId: string; monthStart: string; view: TransactionView; /** Recorded on this day, which is now checked in. */ day?: string }
  | { type: 'deleted'; budgetId: string; monthStart: string; txnId: string }
  | { type: 'habits'; budgetId: string; view: HabitsView };

export async function sendChange(record: OutboxRecord): Promise<Sent | undefined> {
  const shown = (v: Base, view: TransactionView): Sent => ({ type: 'transaction', budgetId: v.budgetId, monthStart: v.monthStart, view });
  switch (record.kind) {
    case 'create': {
      const v = record.payload as CreateVars;
      return { ...shown(v, await trackingApi.putTransaction(v.budgetId, v.txnId, v.body)), day: v.body.date } as Sent;
    }
    case 'patch': {
      const v = record.payload as PatchVars;
      const expectedVersion = current(v.txnId, v.body.expectedVersion);
      const view = await trackingApi.patchTransaction(v.budgetId, v.txnId, { ...v.body, expectedVersion });
      const version = view.private ? undefined : view.version;
      if (version !== undefined && version !== expectedVersion) {
        ours.set(versionKey(v.txnId, expectedVersion), version);
        // Later changes made on top of this one, perhaps sent after a reload.
        await outbox.rewrite(record.scope, (r) => {
          if (r.seq <= record.seq) return undefined;
          if (r.kind === 'patch') return { ...(r.payload as PatchVars), body: { ...(r.payload as PatchVars).body, expectedVersion: version } };
          return r.kind === 'delete' ? { ...(r.payload as DeleteVars), expectedVersion: version } : undefined;
        });
      }
      return shown(v, view);
    }
    case 'delete': {
      const v = record.payload as DeleteVars;
      await trackingApi.deleteTransaction(v.budgetId, v.txnId, current(v.txnId, v.expectedVersion));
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
  if (sent.type === 'habits') {
    await client.cancelQueries({ queryKey: habitsKeys.view(sent.budgetId) });
    return void client.setQueryData(habitsKeys.view(sent.budgetId), sent.view);
  }
  const day = sent.type === 'transaction' ? sent.day : undefined;
  // Until the next answer, which settles it: the streak must not step back.
  if (day) client.setQueryData<HabitsView>(habitsKeys.view(sent.budgetId), (v) => (v && v.today === day ? checkedIn(v, day) : v));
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
