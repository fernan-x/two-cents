import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import type { Dashboard, MonthTransactionsView } from '@two-cents/shared/contracts';

import { api, call, click, euros, expect, type Household, isDesktop, NOV, signIn, tabs, test } from './support/seed';

/** Quickstart scenarios 7 to 10: record an expense in seconds, online or not. */
const add = (page: Page) => page.getByRole('link', { name: 'Ajouter une dépense' });
const sheet = (page: Page) => page.getByRole('dialog', { name: 'Nouvelle dépense' });
const spent = (page: Page) => page.getByRole('link', { name: /^Dépensé :/ });

async function open(page: Page, household: Household, user = household.maelle) {
  await signIn(page, user);
  await expect(spent(page)).toBeVisible();
}
async function openSheet(page: Page) {
  await click(add(page));
  await expect(page.getByLabel('Montant')).toBeFocused();
}
async function record(page: Page, amount: string, label: string) {
  await openSheet(page);
  await page.keyboard.type(amount);
  await page.keyboard.press('Enter');
  await page.getByLabel('Libellé').fill(label);
  await page.keyboard.press('Enter');
  await expect(sheet(page)).toBeHidden();
}
const transactions = async (h: Household) => (await api(h, h.maelle)<MonthTransactionsView>(`/months/${NOV}/transactions`)).transactions;
const labels = async (h: Household) => (await transactions(h)).flatMap((t) => (t.private ? [] : [t.label]));

test('7. from any page with the keyboard only, under 10 seconds', async ({ page, household }) => {
  test.skip(!isDesktop(page), 'a keyboard');
  await open(page, household);
  const started = Date.now();
  await page.keyboard.press('n');
  await expect(page.getByLabel('Montant')).toBeFocused();
  await page.keyboard.type('42.3');
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Libellé')).toBeFocused();
  await page.keyboard.type('Marché');
  await page.getByRole('button', { name: /^Courses/ }).focus();
  await page.keyboard.press('Space');
  await page.getByLabel('Libellé').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Dépense enregistrée')).toBeVisible();
  expect(Date.now() - started).toBeLessThan(10_000);
  await expect(spent(page)).toContainText(euros(String(196829 + 4230)));
  await expect.poll(() => labels(household)).toContain('Marché');
});

test('with the thumb: keys, label, save; the amount is never lost on the way', async ({ page, household }) => {
  await open(page, household);
  await click(add(page));
  for (const key of ['1', '2', 'Virgule', '5']) await click(sheet(page).getByRole('button', { name: key, exact: true }));
  await expect(page.getByLabel('Montant')).toHaveValue('12,5');
  await click(page.getByRole('button', { name: 'Continuer' }));
  await page.getByLabel('Libellé').fill('Café');
  // Turning the device or resizing keeps what was typed.
  await page.setViewportSize({ width: isDesktop(page) ? 375 : 1280, height: 800 });
  await expect(page.getByLabel('Libellé')).toHaveValue('Café');
  await click(page.getByRole('button', { name: 'Enregistrer' }));
  await expect(sheet(page)).toBeHidden();
  await expect.poll(() => labels(household)).toContain('Café');
});

test('8. 100 expenses recorded offline over two tabs, with interrupted sending, arrive exactly once', async ({ context, page, household }) => {
  await open(page, household);
  const [other] = await tabs(context, 1);
  await other!.goto(`/budgets/${household.budgetId}`);
  await expect(spent(other!)).toBeVisible();
  await context.setOffline(true);
  await record(page, '1', 'un');
  await record(other!, '1', 'deux');
  // Each tab shows and counts what the other recorded.
  for (const p of [page, other!]) {
    await expect(p.getByText('2 changements pas encore envoyés')).toBeVisible();
    await expect(spent(p)).toContainText(euros(String(196829 + 200)));
  }
  // The other 98, as the form writes them.
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve) => (indexedDB.open('two-cents').onsuccess = (e) => resolve((e.target as IDBOpenDBRequest).result)));
    const store = () => db.transaction('outbox', 'readwrite').objectStore('outbox');
    const [model] = await new Promise<{ seq?: number; scope: string; payload: { txnId: string; body: { label: string } } }[]>((resolve) => (store().getAll().onsuccess = (e) => resolve((e.target as IDBRequest).result)));
    const s = store();
    for (let i = 0; i < 98; i += 1) {
      const copy = structuredClone(model!);
      delete copy.seq;
      // The same time-ordered ids as the app's.
      const id = `${model!.scope.slice(0, -12)}${i.toString(16).padStart(12, '0')}`;
      copy.scope = copy.payload.txnId = id;
      copy.payload.body.label = `n${i}`;
      s.add(copy);
    }
    await new Promise((resolve) => (s.transaction.oncomplete = resolve));
    db.close();
  });
  await page.close();
  await other!.close();

  let n = 0;
  const arrived = new Map<string, number>();
  await context.route('**/transactions/*', async (route) => {
    if (route.request().method() !== 'PUT') return route.continue();
    n += 1;
    if (n % 9 === 0) return route.abort(); // never left
    const answer = await route.fetch();
    arrived.set(route.request().url(), (arrived.get(route.request().url()) ?? 0) + 1);
    return n % 13 === 0 ? route.abort() : route.fulfill({ response: answer }); // answer lost
  });
  await context.setOffline(false);
  const again = await tabs(context, 2);
  await Promise.all(again.map((p) => p.goto(`/budgets/${household.budgetId}`)));
  // The delays between attempts pass quickly here.
  await expect
    .poll(
      async () => {
        await again[0]!.clock.fastForward(5000).catch(() => undefined);
        await again[1]!.clock.fastForward(5000).catch(() => undefined);
        return (await labels(household)).length;
      },
      { timeout: 20_000, intervals: [250] },
    )
    .toBe(103);
  const all = await labels(household);
  expect(new Set(all).size).toBe(103);
  // Some were sent twice, as happens on a bad network, and still count once.
  expect([...arrived.values()].some((times) => times > 1)).toBe(true);
  const d = await api(household, household.maelle)<Dashboard>(`/months/${NOV}/dashboard`);
  expect(d.household.spentMinor).toBe(String(196829 + 100 * 100));
  for (const p of again) {
    await expect(spent(p)).toContainText(euros(d.household.spentMinor));
    await expect(p.getByText(/pas encore envoyé/)).toHaveCount(0);
  }
});

test('9 and 10. signing out offline: a warning with the count, then signed out for good', async ({ context, page, household }) => {
  await open(page, household);
  const sessions = async () => (await call<{ sessions: unknown[] }>(household.maelle, 'GET', '/v1/me/sessions')).sessions.length;
  expect(await sessions()).toBe(2);
  // Its files are loaded before the connection goes.
  await page.goto('/settings');
  await expect(page.getByRole('button', { name: 'Se déconnecter' })).toBeVisible();
  await page.goto(`/budgets/${household.budgetId}`);
  await expect(spent(page)).toBeVisible();
  await context.setOffline(true);
  await record(page, '5', 'Perdu');
  // The page can load again, but the server stays out of reach.
  await context.route('**/v1/**', (route) => route.abort());
  await context.setOffline(false);
  await page.goto('/settings');
  await click(page.getByRole('button', { name: 'Se déconnecter' }));
  const warning = page.getByRole('alertdialog');
  await expect(warning).toContainText('1 changement');
  await click(warning.getByRole('button', { name: 'Annuler' }));
  await expect(warning).toBeHidden();
  await click(page.getByRole('button', { name: 'Se déconnecter' }));
  await click(warning.getByRole('button', { name: 'Se déconnecter et les perdre' }));
  await expect(page).toHaveURL(/\/welcome$/);
  await page.reload();
  await expect(page).toHaveURL(/\/welcome$/);

  await context.unroute('**/v1/**');
  await page.reload();
  await expect(page.getByRole('link', { name: 'Se connecter' })).toBeVisible();
  await expect.poll(sessions).toBe(1);
  await page.goto('/');
  await expect(page).toHaveURL(/\/welcome$/);
  expect(await labels(household)).not.toContain('Perdu');
});

test('a month closed meanwhile: nothing is lost, and the expense goes to another month or reopens it', async ({ context, page, household }) => {
  await open(page, household, household.fabien);
  await context.setOffline(true);
  await record(page, '7', 'Tardif');
  await call(household.fabien, 'POST', `/v1/budgets/${household.budgetId}/months/${NOV}/status`, { action: 'close' });
  await context.setOffline(false);
  await click(page.getByRole('link', { name: /À résoudre · 1/ }));
  await expect(page.getByRole('heading', { name: 'Tardif' })).toBeVisible();
  await click(page.getByRole('button', { name: 'Mois clôturé' }));
  await click(page.getByRole('button', { name: 'Rouvrir le mois' }));
  await expect(page.getByText('Tout est envoyé.')).toBeVisible();
  expect(await labels(household)).toContain('Tardif');
});

test('a receipt photo is sent smaller and without its location', async ({ page, household }) => {
  await open(page, household);
  // A 2400 × 1200 JPEG with a comment standing for its metadata.
  const photo = await page.evaluate(async () => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 2400, height: 1200 });
    canvas.getContext('2d')!.fillRect(0, 0, 2400, 600);
    const bytes = new Uint8Array(await (await new Promise<Blob>((r) => canvas.toBlob((b) => r(b!), 'image/jpeg'))).arrayBuffer());
    const secret = new TextEncoder().encode('GPS 48.85 2.35');
    return [...bytes.slice(0, 2), 0xff, 0xfe, 0, secret.length + 2, ...secret, ...bytes.slice(2)];
  });
  await openSheet(page);
  await page.keyboard.type('3');
  await page.keyboard.press('Enter');
  await page.getByLabel('Libellé').fill('Ticket');
  const file = sheet(page).locator('input[type=file]');
  await file.setInputFiles({ name: 'x.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('not an image') });
  await expect(page.getByText(/Cette image n’a pas pu être lue/)).toBeVisible();
  await file.setInputFiles({ name: 'ticket.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(photo) });
  await expect(page.getByRole('img', { name: 'Photo 1' })).toBeVisible();
  const upload = page.waitForRequest((r) => r.url().includes('/receipts/'));
  await click(page.getByRole('button', { name: 'Enregistrer' }));
  const { url, method } = await upload.then((r) => ({ url: r.url(), method: r.method() }));
  expect(method).toBe('PUT');
  await expect.poll(async () => (await transactions(household)).some((t) => !t.private && t.label === 'Ticket' && t.receipts.length === 1)).toBe(true);
  const stored = Buffer.from(await (await fetch(url, { headers: { Authorization: `Bearer ${household.maelle.token}` } })).arrayBuffer());
  expect(stored.includes('GPS')).toBe(false);
  const size = await page.evaluate(async (bytes) => {
    const image = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/jpeg' }));
    return [image.width, image.height];
  }, [...stored]);
  expect(size).toEqual([1600, 800]);
});

test('without storage (some private windows), it works online and says so', async ({ page, household }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'indexedDB', { value: undefined }));
  await open(page, household);
  await expect(page.getByText(/Ce navigateur n’enregistre rien/)).toBeVisible();
  await record(page, '4', 'En ligne');
  await expect.poll(() => labels(household)).toContain('En ligne');
});

test.describe('with the service worker', () => {
  test.use({ serviceWorkers: 'allow' });
  test('any page opens offline, and the API is never stored', async ({ context, page, household, browserName }) => {
    test.skip(browserName !== 'chromium', 'Playwright only drives service workers in Chromium');
    await open(page, household);
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
    await page.waitForTimeout(1200);
    await context.setOffline(true);
    await page.goto(`/budgets/${household.budgetId}/menu`);
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.goto('/settings');
    await expect(page.getByRole('heading', { level: 1, name: 'Maëlle' })).toBeVisible();
    await page.goto(`/budgets/${household.budgetId}`);
    await record(page, '6', 'Hors ligne');
    await page.reload();
    await expect(page.getByText('1 changement pas encore envoyé')).toBeVisible();
    const stored = await page.evaluate(async () => (await Promise.all((await caches.keys()).map(async (k) => (await (await caches.open(k)).keys()).map((r) => new URL(r.url).pathname)))).flat());
    expect(stored).toContain('/index.html');
    expect(stored.filter((p) => p.startsWith('/v1'))).toEqual([]);
    await context.setOffline(false);
    await expect.poll(() => labels(household), { timeout: 15_000 }).toContain('Hors ligne');
  });
});

for (const colorScheme of ['light', 'dark'] as const)
  test(`no accessibility violation and no sideways scrolling, ${colorScheme}`, async ({ page, household }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await open(page, household);
    const check = async (name: string) => {
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      expect(violations.map((v) => `${name}: ${v.id} ${v.nodes.map((n) => `${n.target.join(' ')} ${n.any[0]?.message ?? ''}`).join(' | ')}`)).toEqual([]);
      for (const width of [320, page.viewportSize()!.width]) {
        const { height, width: before } = page.viewportSize()!;
        await page.setViewportSize({ width, height });
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${name} at ${width}`).toBeLessThanOrEqual(0);
        await page.setViewportSize({ width: before, height });
      }
    };
    await openSheet(page);
    await page.keyboard.type('12,5');
    // Until the last key has arrived, the button is off, and pale.
    await expect(page.getByLabel('Montant')).toHaveValue('12,5');
    await expect(page.getByRole('button', { name: 'Continuer' })).toBeEnabled();
    await check('amount');
    await page.keyboard.press('Enter');
    await expect(page.getByLabel('Libellé')).toBeVisible();
    await check('details');
  });
