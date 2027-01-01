import { IDBFactory } from 'fake-indexeddb';

import { me } from '../../../test/fixtures';

const KEY = btoa(String.fromCharCode(...new Uint8Array(65).fill(4))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fetchMock = vi.fn<(path: string, init: RequestInit) => Promise<Response>>();
const sent = (method: string) => fetchMock.mock.calls.filter(([, i]) => i.method === method).map(([p, i]) => [p, i.body ? JSON.parse(i.body as string) : undefined]);

/** What a browser that supports notifications offers. */
function fakeBrowser({ answer = 'granted', permission = 'default' }: { answer?: NotificationPermission; permission?: NotificationPermission } = {}) {
  let current: object | null = null;
  const unsubscribe = vi.fn(async () => ((current = null), true));
  const shown = { close: vi.fn() };
  const make = (key: Uint8Array<ArrayBuffer>) => ({
    options: { applicationServerKey: key.buffer },
    toJSON: () => ({ endpoint: 'https://push.example/1', keys: { p256dh: 'p', auth: 'a' } }),
    unsubscribe,
  });
  const pushManager = { getSubscription: async () => current, subscribe: vi.fn(async (o: { applicationServerKey: Uint8Array<ArrayBuffer> }) => (current = make(o.applicationServerKey))) };
  const registration = { pushManager, getNotifications: async () => [shown] };
  const notification = { permission, requestPermission: vi.fn(async () => (notification.permission = answer)) };
  vi.stubGlobal('Notification', notification);
  vi.stubGlobal('PushManager', class {});
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { ready: Promise.resolve(registration), getRegistration: async () => registration } });
  return { pushManager, notification, unsubscribe, shown, has: () => current !== null, subscribeWith: (key: Uint8Array<ArrayBuffer>) => (current = make(key)) };
}

async function open(signedIn: string | null = me.id) {
  vi.resetModules();
  const { appState } = await import('@/storage/app-state');
  if (signedIn) await appState.setMe({ ...me, id: signedIn });
  return { ...(await import('./browser')), appState };
}

beforeEach(() => {
  Object.defineProperty(globalThis, 'indexedDB', { value: new IDBFactory(), configurable: true, writable: true });
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockReset().mockImplementation(async (path) => (path === '/v1/push/web-key' ? new Response(JSON.stringify({ publicKey: KEY })) : new Response(null, { status: 204 })));
});
afterEach(() => {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, 'serviceWorker');
  vi.restoreAllMocks();
});

const other = '01910000-0000-7000-8000-00000000ffff';

describe('notifications of this browser (spec 007 FR-051)', () => {
  it('asks for the permission first, then registers this browser', async () => {
    const browser = fakeBrowser();
    const n = await open();
    expect(await n.notificationState()).toBe('off');
    browser.notification.requestPermission.mockImplementationOnce(async () => {
      expect(sent('PUT')).toEqual([]);
      return (browser.notification.permission = 'granted');
    });
    await n.enableNotifications();
    expect(sent('PUT')).toEqual([['/v1/me/push-devices/web', { endpoint: 'https://push.example/1', keys: { p256dh: 'p', auth: 'a' }, timeZone: expect.any(String) }]]);
    expect(await n.notificationState()).toBe('on');
  });

  it.each([
    ['denied', 'denied'],
    ['default', 'dismissed'],
  ] as const)('says why it stays off when the answer is %s', async (answer, reason) => {
    fakeBrowser({ answer });
    const n = await open();
    await expect(n.enableNotifications()).rejects.toMatchObject({ reason });
    expect(sent('PUT')).toEqual([]);
    expect(await n.notificationState()).toBe(answer === 'denied' ? 'denied' : 'off');
  });

  it('never asks when the server sends nothing', async () => {
    const browser = fakeBrowser();
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ error: { code: 'NOT_FOUND' } }), { status: 404 }));
    const n = await open();
    expect(await n.notificationState()).toBe('unavailable');
    await expect(n.enableNotifications()).rejects.toMatchObject({ reason: 'unavailable' });
    expect(browser.notification.requestPermission).not.toHaveBeenCalled();
  });

  it('explains a browser without notifications, and an iPhone before installation', async () => {
    const n = await open();
    expect(await n.notificationState()).toBe('unsupported');
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)');
    expect(await n.notificationState()).toBe('install');
    await expect(n.enableNotifications()).rejects.toMatchObject({ reason: 'install' });
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    expect(await n.notificationState()).toBe('unsupported');
  });

  it('turns off here and on the server', async () => {
    const browser = fakeBrowser();
    const n = await open();
    await n.enableNotifications();
    await n.disableNotifications();
    expect(sent('DELETE')).toEqual([['/v1/me/push-devices/current', undefined]]);
    expect(browser.has()).toBe(false);
    expect(await n.notificationState()).toBe('off');
    await n.keepNotifications();
    expect(sent('PUT')).toHaveLength(1);
  });

  it('registers again at each opening, for the same member only', async () => {
    const browser = fakeBrowser();
    const first = await open();
    await first.enableNotifications();
    const again = await open();
    await again.keepNotifications();
    expect(sent('PUT')).toHaveLength(2);
    expect(browser.pushManager.subscribe).toHaveBeenCalledTimes(1);

    const someoneElse = await open(other);
    expect(await someoneElse.notificationState()).toBe('off');
    await someoneElse.keepNotifications();
    expect(sent('PUT')).toHaveLength(2);
    expect(browser.has()).toBe(false);
  });

  it('subscribes again when the server has another key', async () => {
    const browser = fakeBrowser();
    browser.subscribeWith(new Uint8Array(65).fill(9));
    const n = await open();
    await n.enableNotifications();
    expect(browser.unsubscribe).toHaveBeenCalledTimes(1);
    expect(browser.pushManager.subscribe).toHaveBeenCalledTimes(1);
  });

  it('leaves nothing at sign-out, even when it happens during the registration', async () => {
    const browser = fakeBrowser();
    const n = await open();
    await n.enableNotifications();
    await n.forgetNotifications();
    expect(browser.has()).toBe(false);
    expect(browser.shown.close).toHaveBeenCalled();
    expect(await n.appState.getNotifiedMember()).toBeNull();

    fetchMock.mockImplementation(async (_p, i) => {
      if (i.method === 'PUT') await (await import('@/storage/db')).storage().then((db) => db.app.clear());
      return new Response(null, { status: 204 });
    });
    await n.enableNotifications();
    expect(browser.has()).toBe(false);
    expect(await n.appState.getNotifiedMember()).toBeNull();
  });
});
