import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import type { Dashboard } from '@two-cents/shared/contracts';
import type { Figure } from '@two-cents/shared/domain';

import { api, click, euros, expect, isDesktop, mailedLink, NOV, PASSWORD, plain, signIn, tabs, test } from './support/seed';

/** Quickstart scenarios 1 to 6: sign in and see the month. */
const month = (page: Page) => page.getByRole('heading', { level: 1, name: /Novembre 2026/ });

/** What the API says for the figure behind an address. */
function valueOf(d: Dashboard, f: Figure): string {
  const member = (id: string | null) => d.members.find((m) => m.membershipId === id)!;
  const h = d.household;
  switch (f.type) {
    case 'income': return h.countedIncomeMinor;
    case 'other_income': return h.otherIncomeMinor;
    case 'planned': return h.plannedMinor;
    case 'spent': return h.spentMinor;
    case 'left_over': return h.leftOverMinor;
    case 'whats_left': return member(f.membershipId).whatsLeftMinor;
    case 'transfer': return member(f.membershipId).transfer.plannedMinor;
    case 'personal_spent': return member(f.membershipId).personalSpentMinor;
    case 'unplanned': return d.unplanned.amountMinor;
    case 'group': {
      const g = d.groups.find((x) => x.group === f.group)!.totals;
      return f.side === 'planned' ? g.plannedAll : g.actual;
    }
    case 'category': {
      const c = d.categories.find((x) => x.kind === f.kind && x.categoryId === f.categoryId)!;
      return f.side === 'planned' ? c.plannedMinor : c.actualMinor;
    }
    case 'savings': {
      const s = f.membershipId === null ? h : member(f.membershipId);
      return f.side === 'planned' ? s.plannedSavingsMinor : s.savedMinor;
    }
  }
}

test('1. every figure is the server’s, and each opens rows adding up to it', async ({ page, household }) => {
  await signIn(page, household.maelle);
  await expect(month(page)).toBeVisible();
  const d = await api(household, household.maelle)<Dashboard>(`/months/${NOV}/dashboard`);
  // The spec's example: Maëlle's plan is 6,84 € above her income, told by an icon and a word.
  await expect(page.getByRole('link', { name: /^Reste à vivre, Maëlle : moins 6,84/ })).toContainText('-6,84');
  await expect(page.getByText('Dépassement').first()).toBeVisible();

  const links = page.locator('a[href*="/breakdown?"]');
  const figures = await links.evaluateAll((all) => all.map((a) => ({ href: a.getAttribute('href')!, text: a.textContent! })));
  expect(figures.length).toBeGreaterThan(20);
  for (const { href, text } of figures) {
    const figure = JSON.parse(new URL(href, 'http://x').searchParams.get('figure')!) as Figure;
    expect(plain(text), href).toContain(euros(valueOf(d, figure)));
  }

  const spent = page.getByRole('link', { name: /^Dépensé :/ });
  await click(spent);
  const panel = page.getByRole('dialog', { name: 'Dépensé' });
  await expect(panel.getByTestId('breakdown-total')).toContainText(euros(d.household.spentMinor));
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(spent).toBeFocused();
});

test('2. still signed in after closing the page, with figures before the network answers', async ({ context, page, household }) => {
  await signIn(page, household.maelle);
  await expect(page.getByRole('link', { name: /^Dépensé :/ })).toBeVisible();
  // Saved a moment after they arrive.
  await page.waitForTimeout(1200);
  await page.close();
  await context.route('**/v1/**', (route) => route.abort());
  const again = await context.newPage();
  await again.goto('/');
  await expect(month(again)).toBeVisible();
  await expect(again.getByRole('link', { name: /^Dépensé :/ })).toBeVisible();
  await expect(again.getByText(/Dernière mise à jour/)).toBeVisible();
});

test('3. no session secret can be read by the page', async ({ context, page, household }) => {
  await signIn(page, household.maelle);
  await expect(month(page)).toBeVisible();
  await page.waitForTimeout(1200);
  const seen = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open('two-cents');
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    const stores = await Promise.all(
      [...db.objectStoreNames].map((name) => new Promise((resolve) => (db.transaction(name).objectStore(name).getAll().onsuccess = (e) => resolve((e.target as IDBRequest).result)))),
    );
    return JSON.stringify([document.cookie, { ...localStorage }, { ...sessionStorage }, stores]);
  });
  const cookies = (await context.cookies('http://localhost:4173/v1/auth/web')).filter((c) => c.name.includes('tc_refresh'));
  expect(cookies).toHaveLength(1);
  expect(cookies[0]).toMatchObject({ httpOnly: true, sameSite: 'Strict', path: '/v1/auth' });
  expect(seen).toContain('Maison');
  expect(seen).not.toContain(cookies[0]!.value);
  expect(seen).not.toMatch(/eyJ[\w-]+\.|refreshToken|accessToken/);
});

test('4. four tabs reloading together, several times, stay signed in', async ({ context, page, household }) => {
  await signIn(page, household.maelle);
  const all = [page, ...(await tabs(context, 3))];
  await Promise.all(all.map((p) => p.goto(`/budgets/${household.budgetId}`)));
  for (let round = 0; round < 3; round += 1) {
    await Promise.all(all.map((p) => p.reload()));
    for (const p of all) await expect(month(p)).toBeVisible();
  }
});

test('5. signing out in one tab empties the others, Back included', async ({ context, page, household }) => {
  await signIn(page, household.maelle);
  await expect(month(page)).toBeVisible();
  const other = await context.newPage();
  await other.goto(`/budgets/${household.budgetId}`);
  await expect(month(other)).toBeVisible();
  // A page of ours to go back to.
  await other.goto(`/budgets/${household.budgetId}?month=2026-10-01`);
  await other.goto(`/budgets/${household.budgetId}`);
  await expect(month(other)).toBeVisible();

  await page.goto('/settings');
  await click(page.getByRole('button', { name: 'Se déconnecter' }));
  for (const p of [page, other]) {
    await expect(p).toHaveURL(/\/welcome$/);
    await expect(p.getByText('€')).toHaveCount(0);
  }
  await other.goBack();
  await expect(other.getByRole('link', { name: 'Se connecter' })).toBeVisible();
  await expect(other.getByText('€')).toHaveCount(0);
  await other.reload();
  await expect(other).toHaveURL(/\/welcome$/);
});

test('6. a new account confirms its address, is asked for a code, then creates a budget', async ({ page }, info) => {
  const email = `nouveau-${info.project.name}-${Date.now()}-${info.workerIndex}@example.com`;
  await page.goto('/sign-up');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Prénom').fill('Nouveau');
  await page.getByLabel('Mot de passe', { exact: true }).fill(PASSWORD);
  await click(page.getByRole('button', { name: 'Créer un compte' }));
  await expect(page).toHaveURL(/join-code/);

  await page.goto(await mailedLink(email, '/l/confirm'));
  await expect(page.getByRole('heading', { name: 'E-mail confirmé' })).toBeVisible();
  // The single-use token has left the address.
  await expect(page).toHaveURL(/\/l\/confirm$/);
  await click(page.getByRole('link', { name: 'Continuer' }));
  await click(page.getByRole('link', { name: /Créer un budget/ }));
  await page.getByLabel('Nom').fill('Chez nous');
  await page.keyboard.press('Enter');
  await expect(month(page)).toBeVisible();
  await expect(page.getByText(/Pas encore de plan pour Novembre 2026/)).toBeVisible();
});

test('the keyboard alone signs in, switches view and reads a figure', async ({ page, household, browserName }) => {
  // Safari only reaches links with Option+Tab, unless its preference is on.
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab';
  await signIn(page, household.maelle);
  await expect(month(page)).toBeFocused();
  const focused = () => page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.closest('label')?.textContent ?? '');
  const reach = async (wanted: RegExp) => {
    for (let i = 0; i < 40; i += 1) {
      if (wanted.test(await focused())) return;
      await page.keyboard.press(tab);
    }
    throw new Error(`Never reached ${wanted}`);
  };
  await reach(/^Nous$/);
  await page.keyboard.press('ArrowRight');
  await expect(page.getByText(/^Vue de /)).toBeVisible();
  await reach(/^Reste à vivre/);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect.poll(focused).toMatch(/^Reste à vivre/);
});

for (const colorScheme of ['light', 'dark'] as const)
  test(`no accessibility violation and no sideways scrolling, ${colorScheme}`, async ({ page, household }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    const check = async (name: string) => {
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
      expect(violations.map((v) => `${name}: ${v.id} ${v.nodes.map((n) => `${n.target.join(' ')} ${n.any[0]?.message ?? ''}`).join(' | ')}`)).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), name).toBeLessThanOrEqual(0);
    };
    await page.goto('/welcome');
    await expect(page.getByRole('link', { name: 'Se connecter' })).toBeVisible();
    await check('welcome');
    await page.goto('/sign-up');
    await expect(page.getByLabel('Prénom')).toBeVisible();
    await check('sign-up');
    await signIn(page, household.maelle);
    await expect(page.getByRole('link', { name: /^Dépensé :/ })).toBeVisible();
    await check('dashboard');
    await page.goto(`/budgets/${household.budgetId}/menu`);
    await expect(page.getByRole('dialog')).toBeVisible();
    await check('menu');
    for (const [address, title] of [['/budgets/new', 'Créer un budget'], ['/budgets/picker', /budgets/i], ['/settings', 'Maëlle'], ['/settings/sessions', /appareils/i]] as const) {
      await page.goto(address);
      await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
      await check(address);
    }
  });

test('the navigation fits the width', async ({ page, household }) => {
  await signIn(page, household.maelle);
  await expect(month(page)).toBeVisible();
  const side = page.getByRole('navigation', { name: 'Navigation principale' });
  if (isDesktop(page)) {
    await expect(side.getByRole('link')).toHaveCount(8);
    await expect(page.getByRole('banner')).toBeHidden();
  } else {
    await expect(side).toBeHidden();
    await click(page.getByRole('banner').getByRole('link', { name: 'Menu du budget' }));
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.goBack();
    await expect(page.getByRole('dialog')).toBeHidden();
  }
});

test('someone else’s budget looks like an unknown address', async ({ page, household }) => {
  await signIn(page, household.olivia);
  await page.goto(`/budgets/${household.budgetId}`);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const refused = await page.getByRole('main').textContent();
  await page.goto('/nowhere');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  expect(await page.getByRole('main').textContent()).toBe(refused);
});
