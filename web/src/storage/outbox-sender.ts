import { ApiError } from '@/auth/api-client';
import type { TabMessage } from '@/auth/tabs';

import type { OutboxRecord } from './db';
import { OUTBOX_FORMAT, type Outbox } from './outbox';

/** The phone's delays between attempts. */
export const retryDelay = (attempt: number) => Math.min(30_000, 1000 * 2 ** attempt);

/** A definite no. Anything else (network, server failure, limits, an ended session) is tried again later. */
const isRefusal = (error: unknown): error is ApiError =>
  error instanceof ApiError && error.status >= 400 && error.status < 500 && ![401, 408, 425, 429].includes(error.status);

/** Can still be undone. */
export const isHeld = (r: OutboxRecord, now = Date.now()) => r.sendAfter !== undefined && r.sendAfter > now;

/** Nothing else can be sent either: no need to try the other changes. */
const isHopeless = (error: unknown) => error instanceof ApiError && (error.code === 'NETWORK' || error.status === 401 || error.status === 429);

/**
 * Sends the waiting changes in order, one tab at a time (research R8). A change leaves the outbox
 * only after a definite answer; the ids come from the browser, so sending twice records once.
 */
export function createSender<Sent>({
  outbox,
  send,
  apply,
  settle,
  isOnline,
  lock,
  tell,
  delay = retryDelay,
}: {
  outbox: Outbox;
  /** Sends one change and returns what the server answered, if the screens need it. */
  send: (record: OutboxRecord) => Promise<Sent | undefined>;
  /** Shows an answer, in the sending tab and in the others, before the change stops being shown as waiting. */
  apply: (sent: Sent) => Promise<void>;
  /** Asks again for the figures of these budgets. */
  settle: (budgetIds: string[]) => void;
  isOnline: () => boolean;
  lock: <T>(work: () => Promise<T>) => Promise<T>;
  tell: (message: TabMessage) => void;
  delay?: (attempt: number) => number;
}) {
  let running: Promise<void> | null = null;
  let again = false;
  let attempt = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let heldTimer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;

  /** Answers whether something must be tried again later. */
  async function drain(): Promise<boolean> {
    const failed = new Set<string>();
    const touched = new Set<string>();
    let later = false;
    while (!stopped && isOnline() && outbox.userId() !== null) {
      const blocked = new Set(failed);
      const next = (await outbox.read()).find((r) => {
        if (blocked.has(r.scope)) return false;
        // Refused, or written by a newer version of the app: its transaction waits.
        if (r.state === 'refused' || r.format > OUTBOX_FORMAT || isHeld(r)) blocked.add(r.scope);
        return !blocked.has(r.scope);
      });
      if (!next) break;
      touched.add(next.budgetId);
      let sent: Sent | undefined;
      try {
        sent = await send(next);
      } catch (error) {
        if (isRefusal(error)) await outbox.failed(next, { code: error.code, status: error.status, details: error.details });
        else {
          await outbox.failed(next, null);
          failed.add(next.scope);
          later = true;
          if (isHopeless(error)) break;
        }
        continue;
      }
      attempt = 0;
      // Signed out meanwhile: nothing of the member may come back into memory.
      const show = outbox.userId() === next.userId ? sent : undefined;
      if (show !== undefined) await apply(show);
      await outbox.sent(next.seq);
      tell({ type: 'outbox-changed', sent: show });
    }
    clearTimeout(heldTimer);
    const held = (await outbox.read()).filter((r) => r.state === 'waiting' && isHeld(r)).map((r) => r.sendAfter!);
    if (held.length && !stopped) heldTimer = setTimeout(() => void flush(), Math.min(...held) - Date.now() + 5);
    if (touched.size && outbox.userId() !== null) {
      settle([...touched]);
      tell({ type: 'outbox-changed', settled: [...touched] });
    }
    return later;
  }

  function flush(): Promise<void> {
    clearTimeout(timer);
    if (running) {
      again = true;
      return running;
    }
    running = (async () => {
      let later = false;
      do {
        again = false;
        // Closed storage counts as "later".
        later = await lock(drain).catch(() => true);
      } while (again && !later);
      if (later && !stopped) {
        timer = setTimeout(() => void flush(), delay(attempt));
        attempt += 1;
      }
    })().finally(() => {
      running = null;
    });
    return running;
  }

  return {
    flush,
    /** Another tab changed, sent or settled something. */
    async hear(message: Extract<TabMessage, { type: 'outbox-changed' }>) {
      if (outbox.userId() === null) return;
      if (message.sent !== undefined) await apply(message.sent as Sent);
      if (message.settled) settle(message.settled);
      await outbox.refresh();
    },
    stop() {
      stopped = true;
      clearTimeout(timer);
      clearTimeout(heldTimer);
    },
  };
}
