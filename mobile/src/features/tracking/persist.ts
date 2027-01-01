import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import type { QueryClient, QueryKey } from '@tanstack/react-query';
import type { Persister, PersistQueryClientOptions } from '@tanstack/react-query-persist-client';
import Storage from 'expo-sqlite/kv-store';

import { isHabitsKey } from '@/features/habits/query-keys';

import { isTrackingKey } from './query-keys';
import { isTrackingMutation } from './mutations';

const KEY = 'two-cents.tracking-cache';
const DAY = 24 * 60 * 60 * 1000;

/**
 * Never change this value: another one discards the saved cache, unsent transactions included
 * (spec 005 research R6). When the shape of a query changes, bump the version inside its key.
 */
const BUSTER = '1.0.0';

/** Saved figures older than this are not shown again; unsent writes have no such limit. */
export const SAVED_QUERY_MAX_AGE = 7 * DAY;

/** What the home screen needs to open with figures and no network (spec 005 R5), plus spec 004's queries. */
function isSavedKey(key: QueryKey): boolean {
  if (key[0] !== 'budgets') return false;
  if (key[1] === 'mine' || key[2] === 'detail' || key[2] === 'dashboard') return true;
  if (key[2] === 'planning') return key[3] === 'month' || key[3] === 'categories';
  return isTrackingKey(key) || isHabitsKey(key);
}

/** Drops queries saved too long ago when the cache is restored; keeps every write. */
function withFreshQueries(persister: Persister): Persister {
  return {
    ...persister,
    restoreClient: async () => {
      const saved = await persister.restoreClient();
      if (!saved) return saved;
      const oldest = Date.now() - SAVED_QUERY_MAX_AGE;
      const queries = saved.clientState.queries
        .filter((q) => q.state.dataUpdatedAt >= oldest)
        // Saved after a failed refresh: the data is good, the error does not survive JSON.
        .map((q) => ({ ...q, state: { ...q.state, status: 'success' as const, error: null, fetchFailureCount: 0, fetchFailureReason: null } }));
      return { ...saved, clientState: { ...saved.clientState, queries } };
    },
  };
}

/**
 * Offline recording (spec 004 R3) and an instant home screen (spec 005 R5): these queries and every
 * pending transaction write are kept in the app sandbox (expo-sqlite key-value store), so they
 * survive a restart. No secrets here: tokens stay in secure storage (Principle III).
 */
export function appPersistOptions(): Omit<PersistQueryClientOptions, 'queryClient'> {
  return {
    persister: withFreshQueries(createAsyncStoragePersister({ storage: Storage, key: KEY, throttleTime: 500 })),
    maxAge: 365 * DAY,
    buster: BUSTER,
    dehydrateOptions: {
      // Figures stay saved when their last refresh failed.
      shouldDehydrateQuery: (query) => query.state.data !== undefined && isSavedKey(query.queryKey),
      // Paused (offline) and failed writes are kept until they are sent or the person discards them.
      shouldDehydrateMutation: (mutation) => isTrackingMutation(mutation.options.mutationKey) && mutation.state.status !== 'success',
    },
  };
}

/** Called on sign-out and account deletion: nothing of the previous person stays on the device. */
export async function clearPersistedCache(client?: QueryClient): Promise<void> {
  client?.clear();
  try {
    await Storage.removeItem(KEY);
  } catch {
    // Already gone.
  }
}
