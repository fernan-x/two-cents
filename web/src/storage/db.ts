import { type DBSchema, type IDBPDatabase, openDB } from 'idb';

/** Figures saved to open at once and offline (data-model.md `queries`). */
export interface SavedQuery {
  key: string;
  budgetId: string | null;
  data: unknown;
  updatedAt: number;
}

export type OutboxKind = 'create' | 'patch' | 'delete' | 'receipt' | 'paidAsPlanned' | 'nothingSpent';

/** Why the server refused a change. */
export interface OutboxError {
  code: string;
  status: number;
  details: object;
}

/** One change not yet accepted by the server (data-model.md `outbox`). */
export interface NewOutboxRecord {
  /** Record format: a newer app must read the older ones (research R9). */
  format: number;
  userId: string;
  budgetId: string;
  /** Changes of one scope are sent in order; a refused one blocks only its own scope. */
  scope: string;
  kind: OutboxKind;
  payload: unknown;
  state: 'waiting' | 'refused';
  attempts: number;
  error?: OutboxError;
  /** Not sent before this time: a deletion can be undone until then. */
  sendAfter?: number;
}
export interface OutboxRecord extends NewOutboxRecord {
  seq: number;
}

export type AppKey = 'me' | 'signOutPending' | 'pendingInvite' | 'shortcuts' | 'notifiedMember';

interface Schema extends DBSchema {
  app: { key: string; value: unknown };
  queries: { key: string; value: SavedQuery; indexes: { budgetId: string } };
  outbox: { key: number; value: NewOutboxRecord & { seq?: number }; indexes: { budgetId: string } };
}

/** No token is ever stored here (Principle III). */
export interface Storage {
  /** False in some private windows: nothing survives a reload, so nothing can be recorded offline. */
  readonly persistent: boolean;
  app: {
    get(key: AppKey): Promise<unknown>;
    set(key: AppKey, value: unknown): Promise<void>;
    delete(key: AppKey): Promise<void>;
    clear(): Promise<void>;
  };
  queries: {
    all(): Promise<SavedQuery[]>;
    put(query: SavedQuery): Promise<void>;
    delete(key: string): Promise<void>;
    deleteBudget(budgetId: string): Promise<void>;
    clear(): Promise<void>;
  };
  outbox: {
    /** In sending order. */
    all(): Promise<OutboxRecord[]>;
    add(record: NewOutboxRecord): Promise<number>;
    /** Changes a record if it is still there: one that was sent, discarded or erased never comes back. */
    update(seq: number, change: Partial<Pick<OutboxRecord, 'payload' | 'state' | 'attempts' | 'error'>>): Promise<void>;
    delete(seq: number): Promise<void>;
    deleteBudget(budgetId: string): Promise<void>;
    clear(): Promise<void>;
  };
}

/** Opens the browser's database, or falls back to memory. Never rejects. */
export async function openStorage(factory: IDBFactory | undefined): Promise<Storage> {
  if (!factory) return inMemory();
  try {
    // `idb` opens the global factory; tests pass their own.
    if (factory !== globalThis.indexedDB) Object.defineProperty(globalThis, 'indexedDB', { value: factory, configurable: true, writable: true });
    const db = await openDB<Schema>('two-cents', 1, {
      upgrade(d) {
        d.createObjectStore('app');
        d.createObjectStore('queries', { keyPath: 'key' }).createIndex('budgetId', 'budgetId');
        d.createObjectStore('outbox', { keyPath: 'seq', autoIncrement: true }).createIndex('budgetId', 'budgetId');
      },
      // A newer version of the app wants to upgrade the database in another tab: let it.
      blocking: (_current, _next, event) => (event.target as IDBDatabase).close(),
    });
    return inDatabase(db);
  } catch {
    return inMemory();
  }
}

function inDatabase(db: IDBPDatabase<Schema>): Storage {
  const deleteBudget = async (store: 'queries' | 'outbox', budgetId: string) => {
    const tx = db.transaction(store, 'readwrite');
    for (let c = await tx.store.index('budgetId').openCursor(budgetId); c; c = await c.continue()) await c.delete();
    await tx.done;
  };
  return {
    persistent: true,
    app: {
      get: (key) => db.get('app', key),
      set: async (key, value) => void (await db.put('app', value, key)),
      delete: (key) => db.delete('app', key),
      clear: () => db.clear('app'),
    },
    queries: {
      all: () => db.getAll('queries'),
      put: async (query) => void (await db.put('queries', query)),
      delete: (key) => db.delete('queries', key),
      deleteBudget: (id) => deleteBudget('queries', id),
      clear: () => db.clear('queries'),
    },
    outbox: {
      all: async () => (await db.getAll('outbox')) as OutboxRecord[],
      add: (record) => db.add('outbox', record),
      update: async (seq, change) => {
        const tx = db.transaction('outbox', 'readwrite');
        const record = await tx.store.get(seq);
        if (record) await tx.store.put({ ...record, ...change });
        await tx.done;
      },
      delete: (seq) => db.delete('outbox', seq),
      deleteBudget: (id) => deleteBudget('outbox', id),
      clear: () => db.clear('outbox'),
    },
  };
}

function inMemory(): Storage {
  const app = new Map<string, unknown>();
  const queries = new Map<string, SavedQuery>();
  const outbox = new Map<number, OutboxRecord>();
  let seq = 0;
  const dropBudget = <K>(map: Map<K, { budgetId: string | null }>, id: string) => map.forEach((v, k) => v.budgetId === id && map.delete(k));
  return {
    persistent: false,
    app: {
      get: async (key) => app.get(key),
      set: async (key, value) => void app.set(key, value),
      delete: async (key) => void app.delete(key),
      clear: async () => app.clear(),
    },
    queries: {
      all: async () => [...queries.values()],
      put: async (query) => void queries.set(query.key, query),
      delete: async (key) => void queries.delete(key),
      deleteBudget: async (id) => dropBudget(queries, id),
      clear: async () => queries.clear(),
    },
    outbox: {
      all: async () => [...outbox.values()].sort((a, b) => a.seq - b.seq),
      add: async (record) => {
        seq += 1;
        outbox.set(seq, { ...record, seq });
        return seq;
      },
      update: async (key, change) => {
        const record = outbox.get(key);
        if (record) outbox.set(key, { ...record, ...change });
      },
      delete: async (key) => void outbox.delete(key),
      deleteBudget: async (id) => dropBudget(outbox, id),
      clear: async () => outbox.clear(),
    },
  };
}

let opened: Promise<Storage> | null = null;

/** The storage of this tab, opened once. */
export function storage(): Promise<Storage> {
  opened ??= openStorage(globalThis.indexedDB);
  return opened;
}
