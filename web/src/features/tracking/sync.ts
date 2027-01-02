import { onlineManager } from '@tanstack/react-query';

import { exclusively, onTabMessage, tellTabs } from '@/auth/tabs';
import { queryClient } from '@/query-client';
import { outbox } from '@/storage/outbox';
import { createSender } from '@/storage/outbox-sender';

import { applySent, type Sent, sendChange, settle } from './mutations';

/** Sends unsent changes whenever it may work: at sign-in, after each change, back online, back in front. */
export function startSync(): () => void {
  const sender = createSender<Sent>({
    outbox,
    send: sendChange,
    apply: (sent) => applySent(queryClient, sent),
    settle: (ids) => settle(queryClient, ids),
    isOnline: () => onlineManager.isOnline(),
    lock: (work) => exclusively('tc-sync', work),
    tell: tellTabs,
  });
  let known = new Set<number>();
  const check = () => {
    const waiting = new Set(outbox.get().flatMap((r) => (r.state === 'waiting' ? [r.seq] : [])));
    // Only when something new waits: a failed attempt has its own delay.
    const fresh = [...waiting].some((seq) => !known.has(seq));
    known = waiting;
    if (fresh) void sender.flush();
  };
  const visible = () => document.visibilityState === 'visible' && known.size > 0 && void sender.flush();
  document.addEventListener('visibilitychange', visible);
  const stops = [
    outbox.subscribe(check),
    onlineManager.subscribe((online) => online && void sender.flush()),
    onTabMessage((m) => m.type === 'outbox-changed' && void sender.hear(m).catch(() => undefined)),
    () => document.removeEventListener('visibilitychange', visible),
    () => sender.stop(),
  ];
  check();
  return () => stops.forEach((stop) => stop());
}
