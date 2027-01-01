import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import type { BudgetDetail, CreatedInvitation, MembersResponse } from '@two-cents/shared/contracts';
import { readFileSync } from 'node:fs';

import { api, call, click, expect, type Household, PASSWORD, signIn, test } from './support/seed';

/** Members, income, budget and account settings (T071 to T073). */
const accessible = async (page: Page) => {
  // A message still fading in has no fair contrast.
  for (const toast of await page.locator('[data-sonner-toast]').all()) await expect(toast).toHaveCSS('opacity', '1');
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()).violations).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
};
const members = async (h: Household) => (await api(h, h.maelle)<MembersResponse>('/members')).members;
/** Who owns the budget, and someone else who contributes. */
async function roles(h: Household) {
  const all = await members(h);
  const users = { Maëlle: h.maelle, Fabien: h.fabien } as Record<string, Household['maelle']>;
  const owner = all.find((m) => m.role === 'owner')!.displayName;
  const other = Object.keys(users).find((n) => n !== owner)!;
  return { owner: users[owner], other: users[other], otherName: other };
}

test('an invitation: link copied, renewed, revoked, and told in the history', async ({ page, household }, info) => {
  const { owner } = await roles(household);
  await signIn(page, owner);
  // Every browser has its own rule about the clipboard: only what the page copies is checked.
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text: string) => void ((window as unknown as { copied: string }).copied = text) } }));
  await page.goto(`/budgets/${household.budgetId}/members`);
  await expect(page.getByRole('heading', { level: 1, name: 'Membres' })).toBeVisible();
  await click(page.getByRole('link', { name: 'Inviter quelqu’un' }));
  const dialog = page.getByRole('dialog');
  await accessible(page);
  await page.screenshot({ path: info.outputPath('invite.png') });
  await click(dialog.getByRole('button', { name: 'Créer un code' }));
  await click(dialog.getByRole('button', { name: 'Copier le lien' }));
  await expect(page.getByText('Lien copié')).toBeVisible();
  const copied = await page.evaluate(() => (window as unknown as { copied: string }).copied);
  expect(new URL(copied).pathname).toMatch(/^\/i\/\w+/);
  await accessible(page);
  await click(dialog.getByRole('button', { name: 'Terminé' }));
  await expect(dialog).toBeHidden();
  await click(page.getByRole('button', { name: 'Renvoyer, Invitation par code' }).first());
  await expect(page.getByText(/Nouveau code : /)).toBeVisible();
  await accessible(page);
  await page.screenshot({ path: info.outputPath('members.png'), fullPage: true });
  const pending = await page.getByRole('button', { name: /^Révoquer,/ }).count();
  await click(page.getByRole('button', { name: 'Révoquer, Invitation par code' }).first());
  await click(page.getByRole('alertdialog').getByRole('button', { name: 'Révoquer' }));
  await expect(page.getByRole('button', { name: /^Révoquer,/ })).toHaveCount(pending - 1);
  await click(page.getByRole('link', { name: 'Historique' }));
  await expect(page.getByText(/a révoqué une invitation/)).toBeVisible();
  await accessible(page);
});

test('a member: role changed beside the list, then removed', async ({ page, household }, info) => {
  const { owner } = await roles(household);
  await signIn(page, owner);
  await page.goto(`/budgets/${household.budgetId}/members`);
  await click(page.getByRole('link', { name: /^Victor/ }));
  const panel = page.getByRole('dialog', { name: 'Victor' });
  await expect(panel.getByRole('radio', { name: /^Lecteur/ })).toBeChecked();
  await panel.getByRole('radio', { name: /^Membre/ }).check({ force: true });
  await expect(page.getByText('Enregistré')).toBeVisible();
  expect((await members(household)).find((m) => m.displayName === 'Victor')?.role).toBe('member');
  await accessible(page);
  await page.screenshot({ path: info.outputPath('member.png') });
  await click(panel.getByRole('button', { name: 'Retirer du budget' }));
  await click(page.getByRole('alertdialog').getByRole('button', { name: 'Retirer du budget' }));
  await expect(panel).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Anciens membres' })).toBeVisible();
});

test('leaving a budget: nothing of it stays in the browser', async ({ page, household }) => {
  const { other } = await roles(household);
  await signIn(page, other);
  await page.goto(`/budgets/${household.budgetId}/members`);
  await click(page.getByRole('button', { name: 'Quitter le budget' }));
  await click(page.getByRole('alertdialog').getByRole('button', { name: 'Quitter le budget' }));
  await expect(page).not.toHaveURL(new RegExp(household.budgetId));
  await page.goto(`/budgets/${household.budgetId}`);
  await expect(page.getByRole('heading', { name: 'Page introuvable' })).toBeVisible();
});

test('budget settings are saved by an admin; the owner deletes by typing the name', async ({ page, household }, info) => {
  const { owner } = await roles(household);
  const root = `/budgets/${household.budgetId}`;
  await signIn(page, owner);
  await page.goto(`${root}/settings`);
  await page.getByLabel('Nom').fill('Chez nous');
  await click(page.getByRole('button', { name: 'Jour suivant' }));
  await click(page.getByRole('button', { name: 'Enregistrer' }));
  await expect(page.getByText('Réglages enregistrés.')).toBeVisible();
  await expect(page.getByText(/s’appliquera à partir du/)).toBeVisible();
  expect(await api(household, owner)<BudgetDetail>('')).toMatchObject({ name: 'Chez nous' });
  await accessible(page);
  await page.screenshot({ path: info.outputPath('settings.png'), fullPage: true });
  await click(page.getByRole('link', { name: 'Supprimer le budget' }));
  const remove = page.getByRole('button', { name: 'Supprimer définitivement' });
  await page.getByRole('textbox', { name: /^Saisissez/ }).fill('Chez');
  await expect(remove).toBeDisabled();
  await page.getByRole('textbox', { name: /^Saisissez/ }).fill('Chez nous');
  await accessible(page);
  await click(remove);
  await expect(page).not.toHaveURL(new RegExp(household.budgetId));
  await page.goto(root);
  await expect(page.getByRole('heading', { name: 'Page introuvable' })).toBeVisible();
});

test('income after joining with a code: typed once, seen by all', async ({ page, household }) => {
  const { owner } = await roles(household);
  const invitation = await call<CreatedInvitation>(owner, 'POST', `/v1/budgets/${household.budgetId}/invitations`, { kind: 'code', role: 'member' });
  await signIn(page, household.olivia);
  await page.goto(new URL(invitation.link).pathname);
  await click(page.getByRole('button', { name: /Accepter|Rejoindre/ }));
  await expect(page.getByRole('heading', { level: 1, name: 'Vos revenus du mois' })).toBeVisible();
  await page.getByRole('textbox').fill('2 450,50');
  await accessible(page);
  await click(page.getByRole('button', { name: 'Enregistrer' }));
  await expect(page).toHaveURL(new RegExp(`/budgets/${household.budgetId}$`));
  const me = (await members(household)).find((m) => m.userId && m.displayName === household.olivia.firstName);
  expect(me?.currentMonthIncome?.amountMinor).toBe('245050');
});

test('the account: profile, export, then deletion after proof of identity', async ({ page, household }, info) => {
  await signIn(page, household.fabien);
  await page.goto('/settings/profile');
  await page.getByLabel('Prénom').fill('Fab');
  await page.getByRole('radio', { name: 'Café' }).check({ force: true });
  await page.getByRole('radio', { name: 'Vert' }).check({ force: true });
  await page.getByRole('radio', { name: 'English' }).check({ force: true });
  await accessible(page);
  await page.screenshot({ path: info.outputPath('profile.png'), fullPage: true });
  await click(page.getByRole('button', { name: 'Enregistrer' }));
  await expect(page.getByRole('heading', { level: 1, name: 'Profile' })).toBeVisible();
  await page.getByRole('radio', { name: 'Français' }).check({ force: true });
  await click(page.getByRole('button', { name: 'Save' }));
  await expect(page.getByRole('heading', { level: 1, name: 'Profil', exact: true })).toBeVisible();

  await page.goto('/settings/export');
  await accessible(page);
  const download = page.waitForEvent('download');
  await click(page.getByRole('button', { name: 'Exporter' }));
  const file = await download;
  expect(file.suggestedFilename()).toBe('two-cents-export-2026-11-16.zip');
  expect(readFileSync(await file.path()).subarray(0, 2).toString()).toBe('PK');

  await page.goto('/settings/delete-account');
  await expect(page.getByText(/Votre compte sera supprimé définitivement le/)).toBeVisible();
  await accessible(page);
  await page.getByLabel('Mot de passe', { exact: true }).fill('mauvais mot de passe');
  await click(page.getByRole('button', { name: 'Supprimer mon compte' }));
  await expect(page.getByRole('alert').filter({ hasText: /\S/ })).toBeVisible();
  await page.getByLabel('Mot de passe', { exact: true }).fill(PASSWORD);
  await click(page.getByRole('button', { name: 'Supprimer mon compte' }));
  await expect(page).toHaveURL(/\/welcome/);
});
