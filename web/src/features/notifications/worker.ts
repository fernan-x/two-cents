import { isInternalAddress } from '@/auth/requested-address';

/** Told by the service worker to the page that must open an address. */
export const OPEN = 'OPEN';

type Worker = Pick<ServiceWorkerGlobalScope, 'registration' | 'clients'>;

/** Shows what the server sent. Always something: a browser stops a worker that receives and shows nothing. */
export async function showPush(worker: Worker, data: Pick<PushMessageData, 'json'> | null): Promise<void> {
  let message: { title?: unknown; body?: unknown; url?: unknown } = {};
  try {
    message = (data?.json() as typeof message | null) ?? {};
  } catch {
    // Not one of ours: the name alone.
  }
  await worker.registration.showNotification(typeof message.title === 'string' ? message.title : 'Two Cents', {
    body: typeof message.body === 'string' ? message.body : undefined,
    icon: '/icons/icon-192.png',
    lang: 'fr',
    data: { url: message.url },
  });
}

/** Opens the address in a window of the app if there is one; never another site. */
export async function openNotification({ clients }: Worker, notification: Pick<Notification, 'close' | 'data'>): Promise<void> {
  notification.close();
  const asked = (notification.data as { url?: unknown } | null)?.url;
  const url = typeof asked === 'string' && isInternalAddress(asked) ? asked : '/';
  const [window] = await clients.matchAll({ type: 'window', includeUncontrolled: true });
  if (!window) return void (await clients.openWindow(url));
  // The page moves by itself: loading it again would lose what is being typed.
  window.postMessage({ type: OPEN, url });
  await window.focus().catch(() => undefined);
}

/** The address a message of the service worker asks this page to open. */
export function addressToOpen(data: unknown): string | null {
  const message = data as { type?: unknown; url?: unknown } | null;
  return message?.type === OPEN && typeof message.url === 'string' && isInternalAddress(message.url) ? message.url : null;
}
