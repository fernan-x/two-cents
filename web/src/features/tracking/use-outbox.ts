import { useMemo, useSyncExternalStore } from 'react';

import type { OutboxRecord } from '@/storage/db';
import { outbox } from '@/storage/outbox';

/** The member's unsent changes, of one budget or of all. The same list until something changes. */
export function useOutbox(budgetId?: string): readonly OutboxRecord[] {
  const all = useSyncExternalStore(outbox.subscribe, outbox.get);
  return useMemo(() => (budgetId === undefined ? all : all.filter((r) => r.budgetId === budgetId)), [all, budgetId]);
}

/** Waiting for the network, or refused and waiting for the member (spec 004 FR-016). */
export function useSyncState(budgetId: string) {
  const all = useOutbox(budgetId);
  return useMemo(() => ({ waiting: all.filter((r) => r.state === 'waiting'), refused: all.filter((r) => r.state === 'refused') }), [all]);
}
