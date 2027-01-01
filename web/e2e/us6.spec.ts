import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';

import { api, click, expect, signIn, test } from './support/seed';

/** Spec 007 US6: installation and notifications. Real devices: quickstart scenario 19. */
const label = /^Notifications sur ce navigateur/;
const ours = (page: Page) => page.getByRole('switch', { name: label });

/** A browser with notifications, whose push service is not called. `answer` is what the member picks. */
const fakePush = (page: Page, answer: NotificationPermission) =>
  page.addInitScript((answer) => {
    const KEY = 'test-push';
    const permission = () => (sessionStorage.getItem(KEY) ?? 'default') as NotificationPermission;
    let current: object | null = null;
    const pushManager = {
      getSubscription: async () => current,
      subscribe: async ({ applicationServerKey }: { applicationServerKey: Uint8Array<ArrayBuffer> }) => {
        const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
        const text = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
        const keys = { p256dh: text(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))), auth: text(crypto.getRandomValues(new Uint8Array(16))) };
        current = { options: { applicationServerKey: applicationServerKey.buffer }, toJSON: () => ({ endpoint: `https://fcm.googleapis.com/fcm/send/${crypto.randomUUID()}`, keys }), unsubscribe: async () => ((current = null), true) };
        return current;
      },
    };
    const registration = { pushManager, getNotifications: async () => [], update: async () => undefined };
    const define = (on: object, name: string, value: unknown) => Object.defineProperty(on, name, { configurable: true, value });
    define(window, 'PushManager', class {});
    define(window, 'Notification', {
      get permission() {
        return permission();
      },
      requestPermission: async () => {
        sessionStorage.setItem(KEY, answer);
        return permission();
      },
    });
    define(navigator, 'serviceWorker', { ready: Promise.resolve(registration), getRegistration: async () => registration, register: async () => registration, addEventListener: () => undefined, removeEventListener: () => undefined });
  }, answer);

const accessible = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(violations.map((v) => `${v.id} ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
};

test('can be installed: manifest and icons', async ({ page }) => {
  await page.goto('/login');
  const href = await page.locator('link[rel=manifest]').getAttribute('href');
  const res = await page.request.get(href!);
  expect(res.headers()['cache-control']).toBe('no-cache');
  const manifest = (await res.json()) as { display: string; start_url: string; icons: { src: string; sizes: string; purpose?: string }[] };
  expect(manifest).toMatchObject({ name: 'Two Cents', display: 'standalone', start_url: '/' });
  expect(manifest.icons.map((i) => i.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']));
  expect(manifest.icons.some((i) => i.purpose === 'maskable')).toBe(true);
  const touch = await page.locator('link[rel=apple-touch-icon]').getAttribute('href');
  for (const [src, size] of [...manifest.icons.map((i) => [i.src, i.sizes] as const), [touch!, '180x180'] as const]) {
    const drawn = await page.evaluate(async (url) => {
      const image = new Image();
      image.src = url;
      await image.decode();
      return `${image.naturalWidth}x${image.naturalHeight}`;
    }, src);
    expect(drawn).toBe(size);
  }
});

test('accepts notifications for this browser, and the choices that need them', async ({ page, household }) => {
  await fakePush(page, 'granted');
  await signIn(page, household.maelle);
  await page.goto('/settings');
  await expect(ours(page)).toBeEnabled();
  await expect(ours(page)).not.toBeChecked();
  await click(ours(page));
  await expect(ours(page)).toBeChecked();
  await accessible(page);

  await page.goto(`/budgets/${household.budgetId}/settings`);
  const nudges = page.getByRole('switch', { name: /^Un petit rappel par jour/ });
  await click(nudges);
  await expect(nudges).toBeChecked();
  const recap = page.getByRole('switch', { name: /^Me prévenir quand un mois est clôturé/ });
  await click(recap);
  await expect(recap).toBeChecked();
  expect(await api(household, household.maelle)('/recap-preference')).toEqual({ enabled: true });
});

test('a refusal is explained and nothing is turned on', async ({ page, household }, info) => {
  await fakePush(page, 'denied');
  await signIn(page, household.maelle);
  await page.goto(`/budgets/${household.budgetId}/settings`);
  const nudges = page.getByRole('switch', { name: /^Un petit rappel par jour/ });
  await click(nudges);
  await expect(page.getByText(/Autorisez-les dans les réglages du navigateur/)).toBeVisible();
  await expect(nudges).not.toBeChecked();
  await page.goto('/settings');
  await expect(page.getByText(/Autorisez-les dans les réglages du navigateur/)).toBeVisible();
  await expect(ours(page)).toBeDisabled();
  await accessible(page);
  await page.screenshot({ path: info.outputPath('refused.png'), fullPage: true });
});

test('an iPhone is told to install the app first', async ({ page, household }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)' });
    Reflect.deleteProperty(window, 'PushManager');
  });
  await signIn(page, household.maelle);
  await page.goto('/settings');
  await expect(page.getByText(/ajoutez d’abord Two Cents à l’écran d’accueil/)).toBeVisible();
  await expect(ours(page)).toBeDisabled();
});
