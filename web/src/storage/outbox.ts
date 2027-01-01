import { tellTabs, type TabMessage } from '@/auth/tabs';

import { type NewOutboxRecord, type OutboxRecord, type Storage, storage } from './db';

/** Current record format. A newer app must keep reading the older ones (research R9). */
export const OUTBOX_FORMAT = 1;

type NewChange = Pick<NewOutboxRecord, 'kind' | 'budgetId' | 'scope' | 'payload'>;

/**
 * Changes not yet accepted by the server (data-model.md `outbox`). The database is the truth; each
 * tab keeps a copy of the signed-in member's records to draw from.
 */
export function createOutbox({ open, tell }: { open: () => Promise<Storage>; tell: (message: TabMessage) => void }) {
  let userId: string | null = null;
  let all: readonly OutboxRecord[] = [];
  let mine: readonly OutboxRecord[] = [];
  let started = 0;
  let shown = 0;
  let askedToPersist = false;
  const listeners = new Set<() => void>();

  const publish = () => {
    mine = userId === null ? [] : all.filter((r) => r.userId === userId);
    listeners.forEach((l) => l());
  };
  const refresh = async () => {
    const turn = ++started;
    const records = await (await open()).outbox.all();
    // An older reading never replaces a newer one.
    if (turn < shown) return;
    shown = turn;
    all = records;
    publish();
  };
  const changed = async () => {
    await refresh();
    tell({ type: 'outbox-changed' });
  };

  return {
    get: () => mine,
    userId: () => userId,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    refresh,
    /** Only this member's changes are shown and sent. */
    setUser(id: string | null) {
      userId = id;
      publish();
    },
    /** Straight from the database, for the sender and for warnings. */
    read: async () => (await (await open()).outbox.all()).filter((r) => r.userId === userId),

    /** Resolves once the change is stored: the screen never waits for the server. */
    async add(change: NewChange): Promise<void> {
      if (userId === null) throw new Error('Nobody is signed in');
      await (await open()).outbox.add({ ...change, format: OUTBOX_FORMAT, userId, state: 'waiting', attempts: 0 });
      if (!askedToPersist) {
        // Browsers may clear a site's storage; not while a change waits, if the member agrees.
        askedToPersist = true;
        void navigator.storage?.persist?.().catch(() => undefined);
      }
      await changed();
    },
    /** Sends a refused change again, corrected or not, in its place. */
    async retry(seq: number, payload?: unknown): Promise<void> {
      await (await open()).outbox.update(seq, { state: 'waiting', error: undefined, ...(payload === undefined ? {} : { payload }) });
      await changed();
    },
    /** Without its creation, a transaction's other changes mean nothing. */
    async discard(record: OutboxRecord): Promise<void> {
      const { outbox } = await open();
      const gone = record.kind === 'create' || record.kind === 'paidAsPlanned' ? (await outbox.all()).filter((r) => r.userId === record.userId && r.scope === record.scope) : [record];
      for (const r of gone) await outbox.delete(r.seq);
      await changed();
    },

    // For the sender, which tells the other tabs itself.
    async sent(seq: number) {
      await (await open()).outbox.delete(seq);
      await refresh();
    },
    async failed(record: OutboxRecord, refused: OutboxRecord['error'] | null) {
      await (await open()).outbox.update(record.seq, { attempts: record.attempts + 1, ...(refused ? { state: 'refused', error: refused } : {}) });
      if (refused) await changed();
    },
  };
}
export type Outbox = ReturnType<typeof createOutbox>;

/** This tab's outbox. */
export const outbox = createOutbox({ open: storage, tell: tellTabs });
