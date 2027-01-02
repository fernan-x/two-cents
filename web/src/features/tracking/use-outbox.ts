import { useEffect, useMemo, useReducer, useSyncExternalStore } from 'react';

import type { OutboxRecord } from '@/storage/db';
import { outbox } from '@/storage/outbox';
import { isHeld } from '@/storage/outbox-sender';

/** The member's unsent changes, of one budget or of all. The same list until something changes. */
export function useOutbox(budgetId?: string): readonly OutboxRecord[] {
  const all = useSyncExternalStore(outbox.subscribe, outbox.get);
  return useMemo(() => (budgetId === undefined ? all : all.filter((r) => r.budgetId === budgetId)), [all, budgetId]);
}

/** Waiting for the network, or refused and waiting for the member (spec 004 FR-016). */
export function useSyncState(budgetId: string) {
  const all = useOutbox(budgetId);
  const held = useHeldDeletions(budgetId);
  return useMemo(
    () => ({ waiting: all.filter((r) => r.state === 'waiting' && !held.includes(r)), refused: all.filter((r) => r.state === 'refused') }),
    [all, held],
  );
}

/** Deletions that can still be undone (spec 004 FR-019). */
export function useHeldDeletions(budgetId: string): readonly OutboxRecord[] {
  const all = useOutbox(budgetId);
  const [turn, again] = useReducer((n: number) => n + 1, 0);
  // `turn`: the time passed is the only thing that changed.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const held = useMemo(() => all.filter((r) => r.state === 'waiting' && isHeld(r)), [all, turn]);
  useEffect(() => {
    if (!held.length) return;
    const timer = setTimeout(again, Math.min(...held.map((r) => r.sendAfter!)) - Date.now() + 5);
    return () => clearTimeout(timer);
  }, [held]);
  return held;
}
