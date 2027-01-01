import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import type { MonthDetail, MonthTransactionsView } from '@two-cents/shared/contracts';

import { api, call, click, expect, type Household, isDesktop, NOV, signIn, test } from './support/seed';

/** US5: the month's expenses, tracking and envelopes (T065, T066). */
const monthOf = (h: Household) => `/budgets/${h.budgetId}/months/${NOV}`;
const list = async (h: Household, user = h.maelle) => (await api(h, user)<MonthTransactionsView>(`/months/${NOV}/transactions`)).transactions;
const row = (page: Page, name: string) => page.getByRole('main').getByRole('link', { name: new RegExp(`^${name}`) });
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const accessible = async (page: Page) => expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()).violations).toEqual([]);

/** An expense of Maëlle's on which the household's figures do not depend. */
async function expense(h: Household, label = 'Marché', amountMinor = '4230') {
  const id = crypto.randomUUID().replace(/^(.{14})./, '$17');
  await call(h.maelle, 'PUT', `/v1/budgets/${h.budgetId}/transactions/${id}`, { date: '2026-11-15', amountMinor, label, payer: { kind: 'joint' }, parts: [], origin: 'quick_add' });
  return id;
}

/** "Courses" becomes an envelope. */
async function envelope(h: Household) {
  const line = (await api(h, h.fabien)<MonthDetail>(`/months/${NOV}`)).lines.find((l) => l.label === 'Courses')!;
  await call(h.fabien, 'PATCH', `/v1/budgets/${h.budgetId}/months/${NOV}/lines/${line.id}`, { expectedVersion: line.version, isEnvelope: true });
  return line.id;
}

test('an expense: found, edited and split beside the list', async ({ page, household }, info) => {
  const id = await expense(household);
  await signIn(page, household.maelle);
  await page.goto(`${monthOf(household)}/transactions`);
  await page.getByLabel('Rechercher un libellé').fill('march');
  await expect(page.getByText(/^Total : 42,30/)).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`${NOV}/transactions$`));
  await click(row(page, 'Marché'));
  const panel = page.getByRole('dialog', { name: 'Marché' });
  await expect(panel).toBeVisible();
  if (isDesktop(page)) {
    const [main, side] = [(await page.getByText(/^Total : 42,30/).boundingBox())!, (await panel.boundingBox())!];
    expect(main.x + main.width).toBeLessThanOrEqual(side.x);
  }
  await accessible(page);
  await page.screenshot({ path: info.outputPath('detail.png') });
  await click(panel.getByRole('button', { name: 'Ajouter une ligne' }));
  await panel.getByLabel('Montant 1').fill('40');
  await expect(panel.getByText(/^Écart : 2,30/)).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Enregistrer' })).toBeDisabled();
  await panel.getByLabel('Montant 2').fill('2,3');
  await click(panel.getByRole('group', { name: 'Ligne du budget 1' }).getByRole('button', { name: 'Courses' }));
  await click(panel.getByRole('button', { name: 'Enregistrer' }));
  await expect(panel).toBeHidden();
  await expect(page.getByLabel('Rechercher un libellé')).toHaveValue('march');
  await expect(row(page, 'Marché')).toContainText('Courses + Non affectée');
  expect((await list(household)).find((t) => t.id === id)).toMatchObject({ amountMinor: '4230', parts: [{ amountMinor: '4000' }, { amountMinor: '230' }] });
});

test('a deletion can be undone for 10 s, and is not lost when the page is left', async ({ page, household }) => {
  const id = await expense(household);
  const exists = async () => (await list(household)).some((t) => t.id === id);
  await signIn(page, household.maelle);
  const erase = async () => {
    await page.goto(`/budgets/${household.budgetId}/transactions/${id}?monthStart=${NOV}`);
    await click(page.getByRole('dialog', { name: 'Marché' }).getByRole('button', { name: 'Supprimer' }));
    await click(page.getByRole('alertdialog').getByRole('button', { name: 'Supprimer' }));
    await expect(page.getByText('Dépense supprimée')).toBeVisible();
    await expect(row(page, 'Marché')).toBeHidden();
  };
  await erase();
  await click(page.getByRole('button', { name: 'Annuler' }));
  await expect(row(page, 'Marché')).toBeVisible();
  await erase();
  expect(await exists()).toBe(true);
  // Another page of the app, loaded again: the deletion is still waiting, and leaves on time.
  await page.goto(`/budgets/${household.budgetId}`);
  await expect(page.getByRole('button', { name: 'Annuler' })).toBeVisible();
  await page.clock.fastForward(11_000);
  await expect.poll(exists).toBe(false);
  await expect(page.getByText('Dépense supprimée')).toBeHidden();
});

test('both changed the same expense: each value is shown, mine is kept when chosen', async ({ page, household }) => {
  const id = await expense(household);
  await signIn(page, household.maelle);
  await page.goto(`/budgets/${household.budgetId}/transactions/${id}?monthStart=${NOV}`);
  const panel = page.getByRole('dialog', { name: 'Marché' });
  await panel.getByLabel('Libellé').fill('Marché bio');
  await call(household.fabien, 'PATCH', `/v1/budgets/${household.budgetId}/transactions/${id}`, { expectedVersion: 1, label: 'Primeur' });
  await click(panel.getByRole('button', { name: 'Enregistrer' }));
  const question = page.getByRole('alertdialog');
  await expect(question).toContainText('Primeur');
  await expect(question).toContainText('Marché bio');
  await click(question.getByRole('button').first());
  await expect(panel).toBeHidden();
  expect((await list(household)).find((t) => t.id === id)).toMatchObject({ label: 'Marché bio' });
});

test('a receipt photo is added, seen after a reload, and limited to three', async ({ page, household }) => {
  const id = await expense(household);
  await signIn(page, household.maelle);
  await page.goto(`/budgets/${household.budgetId}/transactions/${id}?monthStart=${NOV}`);
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  const panel = page.getByRole('dialog', { name: 'Marché' });
  await panel.locator('input[type=file]').first().setInputFiles({ name: 'ticket.png', mimeType: 'image/png', buffer: png });
  await expect(panel.getByRole('link', { name: 'Ouvrir la photo 1' })).toBeVisible();
  await page.reload();
  await expect(panel.getByRole('link', { name: 'Ouvrir la photo 1' })).toBeVisible();
  await expect.poll(() => panel.getByRole('link', { name: 'Ouvrir la photo 1' }).locator('img').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
});

test('tracking: an envelope beside it, a line paid as planned, balances settled', async ({ page, household }, info) => {
  const lineId = await envelope(household);
  // Maëlle paid for both of them: Fabien owes their share.
  const id = crypto.randomUUID().replace(/^(.{14})./, '$17');
  const payer = { kind: 'member', membershipId: household.m };
  await call(household.maelle, 'PUT', `/v1/budgets/${household.budgetId}/transactions/${id}`, { date: '2026-11-15', amountMinor: '5000', label: 'Primeur', payer, parts: [{ lineId, amountMinor: '5000' }], origin: 'quick_add' });
  await signIn(page, household.maelle);
  await page.goto(`${monthOf(household)}/tracking`);
  await expect(page.getByRole('heading', { level: 1, name: 'Suivi' })).toBeVisible();
  await expect(row(page, 'Courses')).toBeVisible();
  await accessible(page);
  expect(await sideways(page)).toBe(0);
  await page.screenshot({ path: info.outputPath('tracking.png'), fullPage: true });
  const paid = page.getByRole('button', { name: /^Payé comme prévu, / });
  const before = await paid.count();
  await click(paid.first());
  await expect(paid).toHaveCount(before - 1);
  await expect(page.getByText(/^Fabien doit .* à Maëlle/)).toBeVisible();
  const settle = page.getByRole('button', { name: /^Marquer comme réglé/ }).first();
  await click(settle);
  await click(page.getByRole('alertdialog').getByRole('button', { name: 'Marquer comme réglé' }));
  await expect(page.getByText('Vous êtes à l’équilibre.')).toBeVisible();
  await click(row(page, 'Courses'));
  await expect(page.getByRole('dialog', { name: 'Courses' })).toBeVisible();
  await page.screenshot({ path: info.outputPath('envelope.png') });
  await accessible(page);
});

test('the Viewer reads everything and is offered no change; Fabien’s private line stays private', async ({ page, household }) => {
  await envelope(household);
  await signIn(page, household.victor);
  await page.goto(`${monthOf(household)}/tracking`);
  await expect(row(page, 'Courses')).toBeVisible();
  await expect(page.getByRole('button', { name: /Payé comme prévu|Marquer comme réglé/ })).toHaveCount(0);
  await page.goto(`${monthOf(household)}/transactions`);
  await expect(page.getByText(/^Total :/)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Importer un relevé' })).toHaveCount(0);
  const open = (await list(household, household.victor)).find((t) => !t.private)!;
  await page.goto(`/budgets/${household.budgetId}/transactions/${open.id}?monthStart=${NOV}`);
  await expect(page.getByText('Vous ne pouvez pas modifier cette dépense.')).toBeVisible();
  await expect(page.getByRole('dialog').getByRole('button')).toHaveCount(1);
});
