import type { Query, QueryClient, QueryKey } from '@tanstack/react-query';

import { isHabitsKey } from '@/features/habits/query-keys';
import { isTrackingKey } from '@/features/tracking/query-keys';

import { type SavedQuery, storage } from './db';

/** Saved figures older than this are not shown again. */
export const SAVED_QUERY_MAX_AGE = 7 * 24 * 60 * 60 * 1000;
/** Several changes in a row are written once. */
const DELAY = 500;
/** A month that is polled and has not changed only needs its "updated at" refreshed now and then. */
const UNCHANGED_DELAY = 60_000;

/** What the home screen needs to open with figures and no network (spec 005 R5), plus spec 004's queries. */
export function isSavedKey(key: QueryKey): boolean {
  if (key[0] !== 'budgets') return false;
  if (key[1] === 'mine' || key[2] === 'detail' || key[2] === 'dashboard') return true;
  if (key[2] === 'planning') return key[3] === 'month' || key[3] === 'categories';
  return isTrackingKey(key) || isHabitsKey(key);
}

let stop: (() => Promise<void>) | null = null;

/** Puts the saved figures back in memory, then saves every new one until `stopSavingQueries`. */
export async function restoreSavedQueries(client: QueryClient): Promise<void> {
  await stopSavingQueries();
  const startSaving = save(client);
  try {
    const db = await storage();
    const oldest = Date.now() - SAVED_QUERY_MAX_AGE;
    for (const saved of await db.queries.all()) {
      if (saved.updatedAt < oldest) void db.queries.delete(saved.key);
      else {
        const key = JSON.parse(saved.key) as QueryKey;
        // Never over something fresher that is already on screen.
        if ((client.getQueryState(key)?.dataUpdatedAt ?? 0) >= saved.updatedAt) continue;
        client.setQueryData(key, saved.data, { updatedAt: saved.updatedAt });
        // Shown at once, then always checked: a change made just before a reload may not have been saved.
        void client.invalidateQueries({ queryKey: key, exact: true });
      }
    }
  } catch {
    // Unreadable storage: the app opens from the server.
  }
  startSaving();
}

/** To call before erasing: resolves once nothing more will be written. */
export async function stopSavingQueries(): Promise<void> {
  const current = stop;
  stop = null;
  await current?.();
}

function save(client: QueryClient): () => void {
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let writing: Promise<unknown> = Promise.resolve();
  let unsubscribe = () => {};
  const waiting = new Map<string, SavedQuery>();
  const written = new Map<string, { data: unknown; at: number }>();

  const flush = () => {
    timer = undefined;
    const queries = [...waiting.values()];
    waiting.clear();
    writing = writing
      .then(async () => {
        const db = await storage();
        for (const q of queries) if (!stopped) await db.queries.put(q);
      })
      // Full or closed storage: the figures on screen are unaffected.
      .catch(() => undefined);
  };
  const changed = (query: Query) => {
    const { data, dataUpdatedAt } = query.state;
    const last = written.get(query.queryHash);
    if (last && last.data === data && dataUpdatedAt - last.at < UNCHANGED_DELAY) return;
    written.set(query.queryHash, { data, at: dataUpdatedAt });
    const [, budgetId] = query.queryKey;
    waiting.set(query.queryHash, { key: JSON.stringify(query.queryKey), budgetId: budgetId === 'mine' ? null : String(budgetId), data, updatedAt: dataUpdatedAt });
    timer ??= setTimeout(flush, DELAY);
  };
  stop = async () => {
    stopped = true;
    unsubscribe();
    clearTimeout(timer);
    await writing;
  };
  return () => {
    if (stopped) return;
    unsubscribe = client.getQueryCache().subscribe((event) => {
      if (event.type === 'removed') {
        // Access lost: what was about to be saved must not come back.
        waiting.delete(event.query.queryHash);
        written.delete(event.query.queryHash);
      } else if (event.type === 'updated' && event.action.type === 'success' && isSavedKey(event.query.queryKey)) changed(event.query);
    });
  };
}
