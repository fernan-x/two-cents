import type { Page } from '@playwright/test';

import { call, click, expect, type Household, mailedLink, newHousehold, NOV, PASSWORD, signIn, test } from './support/seed';

/** Quickstart scenarios 14 and 15: every link and address works in a browser. */
const title = (page: Page) => page.getByRole('heading', { level: 1 });
const newEmail = () => `lien-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;

async function signUp(page: Page, email: string) {
  await click(page.getByRole('link', { name: 'Créer un compte' }).first());
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Prénom').fill('Nora');
  await page.getByLabel('Mot de passe', { exact: true }).fill(PASSWORD);
  await click(page.getByRole('button', { name: 'Créer un compte' }));
}

test('14. an invitation opened without an account is joined without opening it again', async ({ page, household }) => {
  const { link } = await call<{ link: string }>(household.fabien, 'POST', `/v1/budgets/${household.budgetId}/invitations`, { kind: 'code', role: 'member' });
  await page.goto(new URL(link).pathname);
  await expect(page).toHaveURL(/\/welcome$/);
  const email = newEmail();
  await signUp(page, email);
  await expect(page).toHaveURL(/\/i\/[A-Z0-9]+$/);
  await expect(page.getByRole('alert')).toHaveText('Confirmez d’abord votre adresse e-mail.');
  // Joining waits for the address to be confirmed, in this tab or another.
  const mail = await page.context().newPage();
  await mail.goto(await mailedLink(email, '/l/confirm'));
  await expect(title(mail)).toHaveText('E-mail confirmé');
  await mail.close();
  await click(page.getByRole('button', { name: 'Réessayer' }));
  await expect(page.getByText(/Fabien/).first()).toBeVisible();
  await click(page.getByRole('button', { name: 'Accepter' }));
  // The question about the income comes with US5; the member is in either way.
  await expect(page).toHaveURL(new RegExp(`/budgets/${household.budgetId}`));
  await page.goto('/');
  await expect(title(page)).toContainText('Novembre 2026');
});

test('15. a budget of others and an invented one show the same page', async ({ page, household }) => {
  const others = await newHousehold();
  await signIn(page, household.fabien);
  const seen: (string | null)[] = [];
  for (const path of [`/budgets/${others.budgetId}`, `/budgets/${others.budgetId}/months/${NOV}`, '/budgets/01a2d1f2-f200-7377-813c-000000000000', '/budgets/not-an-id', '/nowhere']) {
    await page.goto(path);
    await expect(title(page)).toHaveText('Page introuvable');
    seen.push(await page.getByRole('main').textContent());
  }
  expect(new Set(seen).size).toBe(1);
});

test('signing in opens the address asked for', async ({ page, household }) => {
  const asked = `/budgets/${household.budgetId}/months/${NOV}/history`;
  await page.goto(asked);
  await click(page.getByRole('link', { name: 'Se connecter' }));
  await page.getByLabel('E-mail').fill(household.fabien.email);
  await page.getByLabel('Mot de passe', { exact: true }).fill(PASSWORD);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(new RegExp(`${asked}$`));
});

const addresses = (h: Household) => {
  const b = `/budgets/${h.budgetId}`;
  return [b, `${b}?month=2026-10-01`, `${b}/menu`, `${b}/months`, `${b}/months/new?period=2026-12-01`, `${b}/months/${NOV}`, `${b}/months/${NOV}/line?group=one_off_shared`, `${b}/months/${NOV}/income`, `${b}/months/${NOV}/history`, `${b}/transactions/pending`, '/budgets/picker', '/budgets/new', '/settings', '/settings/sessions'];
};

test('every address can be reloaded, bookmarked and gone back to', async ({ page, household }) => {
  await signIn(page, household.fabien);
  const path = () => new URL(page.url()).pathname + new URL(page.url()).search;
  const shown = new Map<string, string>();
  /** The title of the page, or of the panel in front of it. */
  const heading = async () => {
    const h = page.getByRole('dialog').getByRole('heading').or(title(page)).first();
    await expect(h).toBeVisible();
    return (await h.textContent())!;
  };
  const all = addresses(household);
  for (const a of all) {
    await page.goto(a);
    // Its own title, not the one shown while loading.
    await page.waitForLoadState('networkidle');
    const text = await heading();
    expect(text, a).not.toMatch(/introuvable|problème/);
    expect(path()).toBe(a);
    shown.set(a, text);
  }
  await page.reload();
  expect(path()).toBe(all.at(-1));
  for (const a of all.slice(0, -1).reverse()) {
    await page.goBack();
    await expect.poll(path).toBe(a);
    await expect.poll(heading, a).toBe(shown.get(a));
  }
  await page.goForward();
  await expect.poll(path).toBe(all[1]);
});

test('a forgotten password and a deleted account come back through their emails', async ({ page }) => {
  const email = newEmail();
  await page.goto('/welcome');
  await signUp(page, email);
  await expect(page).toHaveURL(/join-code/);
  const user = { email, firstName: 'Nora', token: '' };

  await page.goto('/settings');
  await click(page.getByRole('button', { name: 'Se déconnecter' }));
  await expect(page).toHaveURL(/\/welcome$/);
  await page.goto('/forgot-password');
  await page.getByLabel('E-mail').fill(email);
  await page.keyboard.press('Enter');
  await page.goto(await mailedLink(email, '/l/reset'));
  const changed = 'un autre mot de passe solide';
  await page.getByLabel(/Nouveau mot de passe/).fill(changed);
  await page.keyboard.press('Enter');
  await click(page.getByRole('link', { name: 'Se connecter' }));
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Mot de passe', { exact: true }).fill(changed);
  const [answer] = await Promise.all([page.waitForResponse((r) => r.url().endsWith('/v1/auth/login')), page.keyboard.press('Enter')]);
  user.token = ((await answer.json()) as { tokens: { accessToken: string } }).tokens.accessToken;
  await expect(page).not.toHaveURL(/login/);

  const { reauthToken } = await call<{ reauthToken: string }>(user, 'POST', '/v1/auth/reauthenticate', { password: changed });
  await call(user, 'DELETE', '/v1/me', { reauthToken });
  const link = await mailedLink(email, '/l/cancel-deletion');
  await page.goto(link);
  await expect(title(page)).toHaveText('Suppression annulée');
  await expect(page).toHaveURL(/\/l\/cancel-deletion$/);
  await page.goto(link);
  await expect(title(page)).toHaveText("Ce lien n'est plus valide");
});
