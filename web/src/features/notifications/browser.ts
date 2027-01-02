import { type PutWebPushRequest, WebPushKey } from '@two-cents/shared/contracts';

import { ApiError, apiRequest } from '@/auth/api-client';
import { appState } from '@/storage/app-state';

/**
 * Notifications of this browser (spec 007 FR-051, research R12). The browser holds the subscription
 * and the server sends to it; the member who accepted is remembered here, so the next person to sign
 * in on the same browser is never subscribed without having asked.
 */
export type Refusal = 'denied' | 'dismissed' | 'install' | 'unsupported' | 'unavailable';
export type NotificationState = 'on' | 'off' | Exclude<Refusal, 'dismissed'>;

export class NotificationsRefused extends Error {
  constructor(readonly reason: Refusal) {
    super(reason);
  }
}

/** How long a page waits for its service worker; private windows and development have none. */
const WORKER_WAIT = 5000;

const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
// An iPad says it is a Mac, with a touch screen.
const isApplePhone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1);
const isInstalled = () => window.matchMedia('(display-mode: standalone)').matches;
/** An iPhone only offers notifications to an app on its home screen. */
const missing = (): 'install' | 'unsupported' => (isApplePhone() && !isInstalled() ? 'install' : 'unsupported');

/** The server's key; null when it sends no notifications, undefined while unknown. */
let knownKey: string | null | undefined;
async function serverKey(): Promise<string | null> {
  if (knownKey !== undefined) return knownKey;
  try {
    knownKey = (await apiRequest('GET', '/v1/push/web-key', { schema: WebPushKey })).publicKey;
  } catch (error) {
    if (!(error instanceof ApiError && error.status === 404)) throw error;
    knownKey = null;
  }
  return knownKey;
}

const subscribed = async () => (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription() ?? null;
const accepted = async () => {
  const member = await appState.getNotifiedMember();
  return member !== null && member === (await appState.getMe())?.id;
};

/** What the settings show. */
export async function notificationState(): Promise<NotificationState> {
  if (!supported()) return missing();
  // Offline, what this browser knows is enough.
  if ((await serverKey().catch(() => undefined)) === null) return 'unavailable';
  if (Notification.permission === 'denied') return 'denied';
  return Notification.permission === 'granted' && (await accepted()) && (await subscribed()) ? 'on' : 'off';
}

/** Turns notifications on after the member asked for it; throws `NotificationsRefused` with the reason otherwise. */
export async function enableNotifications(): Promise<void> {
  if (!supported()) throw new NotificationsRefused(missing());
  if (knownKey === null) throw new NotificationsRefused('unavailable');
  // Before anything slow: browsers only ask just after a click.
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new NotificationsRefused(permission === 'denied' ? 'denied' : 'dismissed');
  await register();
}

/** Turns them off in this browser only; the browser's permission stays. */
export async function disableNotifications(): Promise<void> {
  await apiRequest('DELETE', '/v1/me/push-devices/current');
  await forgetNotifications();
}

/** At each opening: tells the server about this session's browser, or cleans up after another member. */
export async function keepNotifications(): Promise<void> {
  if (!supported()) return;
  try {
    if (Notification.permission === 'granted' && (await accepted())) await register();
    else await unsubscribe();
  } catch {
    // Offline or no service worker: the next opening tries again.
  }
}

/** At sign-out: nothing more arrives here, and nothing already shown stays. Never fails. */
export async function forgetNotifications(): Promise<void> {
  if (!supported()) return;
  try {
    await appState.setNotifiedMember(null);
    const registration = await navigator.serviceWorker.getRegistration();
    for (const shown of (await registration?.getNotifications()) ?? []) shown.close();
    await unsubscribe();
  } catch {
    // The server ignores signed-out sessions anyway.
  }
}

async function unsubscribe(): Promise<void> {
  await (await subscribed())?.unsubscribe();
}

async function register(): Promise<void> {
  const me = await appState.getMe();
  const key = await serverKey();
  if (key === null) throw new NotificationsRefused('unavailable');
  const { endpoint, keys } = (await subscribe(await worker(), fromBase64Url(key))).toJSON();
  const body: PutWebPushRequest = {
    endpoint: endpoint!,
    keys: { p256dh: keys!.p256dh!, auth: keys!.auth! },
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  };
  await apiRequest('PUT', '/v1/me/push-devices/web', { body });
  // Signed out meanwhile: the browser must not stay subscribed.
  if (me && (await appState.getMe())?.id === me.id) await appState.setNotifiedMember(me.id);
  else await unsubscribe();
}

async function worker(): Promise<ServiceWorkerRegistration> {
  const late = new Promise<never>((_, reject) => setTimeout(() => reject(new NotificationsRefused('unsupported')), WORKER_WAIT));
  return Promise.race([navigator.serviceWorker.ready, late]);
}

async function subscribe({ pushManager }: ServiceWorkerRegistration, key: Uint8Array<ArrayBuffer>): Promise<PushSubscription> {
  const current = await pushManager.getSubscription();
  const currentKey = current?.options.applicationServerKey;
  if (current && currentKey && sameBytes(new Uint8Array(currentKey), key)) return current;
  // Made with another key of the server: its messages would be refused.
  await current?.unsubscribe();
  return pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
}

const sameBytes = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((v, i) => v === b[i]);
const fromBase64Url = (text: string) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
