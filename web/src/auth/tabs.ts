/** What the tabs of one browser tell each other (contracts/browser.md "Tabs of one browser"). */
export type TabMessage =
  | { type: 'token'; token: string; userId: string | null }
  | { type: 'signed-out'; reason?: string }
  | { type: 'budget-lost'; budgetId: string }
  /** `sent`: what the server answered; `settled`: budgets whose figures must be asked again. */
  | { type: 'outbox-changed'; sent?: unknown; settled?: string[] };

// Missing in very old browsers: each tab then works alone, and the server's grace rule still covers reloads.
const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('two-cents');
const listeners = new Set<(message: TabMessage) => void>();
channel?.addEventListener('message', (e: MessageEvent<TabMessage>) => listeners.forEach((l) => l(e.data)));
// Node keeps a process alive for an open channel; browsers have no `unref`.
(channel as unknown as { unref?: () => void } | null)?.unref?.();

/** Tells the other tabs; the sender does not hear itself. */
export function tellTabs(message: TabMessage): void {
  channel?.postMessage(message);
}

export function onTabMessage(listener: (message: TabMessage) => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Runs `work` in one tab at a time. */
export function exclusively<T>(name: 'tc-refresh' | 'tc-sync', work: () => Promise<T>): Promise<T> {
  return navigator.locks ? (navigator.locks.request(name, work) as Promise<T>) : work();
}
