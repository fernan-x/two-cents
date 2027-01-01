import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import type { ListCategoriesResponse, MonthTransactionsView, RecurringRuleList } from '@two-cents/shared/contracts';
import * as XLSX from 'xlsx';

import { api, click, expect, type Household, NOV, signIn, test } from './support/seed';

/** Quickstart scenario 16, recurring expenses, templates and categories (T067 to T070). */
const CSV = { name: 'releve.csv', mimeType: 'text/csv', buffer: Buffer.from('Date;Libellé;Montant\n12/11/2026;CB LECLERC 12/11;-104,47\n14/11/2026;REMB AMAZON;25,00\n??;ILLISIBLE;-1,00\n', 'latin1') };
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const accessible = async (page: Page) =>
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()).violations).toEqual([]);
const labels = async (h: Household) => (await api(h, h.maelle)<MonthTransactionsView>(`/months/${NOV}/transactions`)).transactions.flatMap((t) => (t.private ? [] : [t.label]));

/** As a file dragged from the desktop. */
async function drop(page: Page, label: string, file: { name: string; mimeType: string; buffer: Buffer }) {
  const data = await page.evaluateHandle(
    ({ name, type, base64 }) => {
      const transfer = new DataTransfer();
      transfer.items.add(new File([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], name, { type }));
      return transfer;
    },
    { name: file.name, type: file.mimeType, base64: file.buffer.toString('base64') },
  );
  await page.locator('label').filter({ hasText: label }).dispatchEvent('drop', { dataTransfer: data });
}

test('16. a bank statement is dropped, reviewed, and saved only when confirmed; then known as imported', async ({ page, household }, info) => {
  await signIn(page, household.maelle);
  const address = `/budgets/${household.budgetId}/transactions/import`;
  await page.goto(address);
  await drop(page, 'Choisir un fichier CSV', { ...CSV, name: 'photo.csv', buffer: Buffer.from([0x89, 0x50, 0, 0, 1]) });
  await expect(page.getByText('Ce fichier n’a pas pu être lu.')).toBeVisible();
  await drop(page, 'Choisir un fichier CSV', CSV);
  // The first time, which column is which.
  await expect(page.getByRole('heading', { name: 'Colonnes du fichier' })).toBeVisible();
  await accessible(page);
  await click(page.getByRole('button', { name: 'Continuer' }));
  await expect(page.getByRole('heading', { level: 1, name: 'Vérifier avant d’importer' })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: /LECLERC/ })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: /AMAZON/ })).not.toBeChecked();
  await expect(page.getByRole('checkbox', { name: /ILLISIBLE/ })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Importer 1 dépense' })).toBeEnabled();
  await accessible(page);
  expect(await sideways(page)).toBe(0);
  await page.screenshot({ path: info.outputPath('csv.png'), fullPage: true });
  const before = (await labels(household)).length;
  await click(page.getByRole('checkbox', { name: /AMAZON/ }));
  expect((await labels(household)).length).toBe(before);
  await click(page.getByRole('button', { name: 'Importer 2 dépenses' }));
  await expect(page.getByText('2 dépenses importées')).toBeVisible();
  expect((await labels(household)).length).toBe(before + 2);

  // The same file again: its columns are known, and nothing is proposed twice.
  await page.goto(address);
  await page.getByLabel('Choisir un fichier CSV').setInputFiles(CSV);
  await expect(page.getByText('Déjà importée').first()).toBeVisible();
  await expect(page.getByRole('button', { name: /^Importer 0/ })).toBeDisabled();
  // A reload forgets the file, and says so.
  await page.reload();
  await expect(page.getByText('Aucun relevé en cours d’import.')).toBeVisible();
});

test('16. a spreadsheet is reviewed month by month; an unsupported file is refused with the formats', async ({ page, household }, info) => {
  const book = XLSX.utils.book_new();
  const sheet = [['Budget', 'Maëlle', 'Fabien'], ['DI', null, null], ['Spotify', '12,5', null], ['DCR', null, null], ['Loyer', 950, 950], ['Eau', 'abc', 20]];
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(sheet), 'Septembre 2026');
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(sheet), 'Novembre 2026');
  const file = { name: 'Budget 2026.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }) as Buffer };

  await signIn(page, household.fabien);
  await page.goto(`/budgets/${household.budgetId}/months/import`);
  await drop(page, 'Choisir un fichier', { ...file, name: 'Budget.numbers' });
  await expect(page.getByText('« Budget.numbers » n\'est pas pris en charge. Formats acceptés : .xlsx, .ods')).toBeVisible();
  await drop(page, 'Choisir un fichier', file);
  const september = page.getByRole('group', { name: 'Feuille « Septembre 2026 »' });
  await expect(september).toBeVisible();
  // Novembre exists already: its sheet is left out.
  await expect(page.getByRole('group', { name: 'Feuille « Novembre 2026 »' }).getByRole('switch')).toBeChecked({ timeout: 10_000 });
  await expect(page.getByText('Corrigez ou ignorez les lignes à corriger.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Importer 1 mois' })).toBeDisabled();
  await click(september.getByRole('button', { name: /^Eau/ }));
  await september.getByRole('textbox', { name: 'Maëlle' }).fill('15');
  await expect(page.getByRole('button', { name: 'Importer 1 mois' })).toBeEnabled();
  await accessible(page);
  expect(await sideways(page)).toBe(0);
  await page.screenshot({ path: info.outputPath('xlsx.png'), fullPage: true });
  const months = async () => JSON.stringify(await api(household, household.fabien)('/months'));
  expect(await months()).not.toContain('2026-09-01');
  await click(page.getByRole('button', { name: 'Importer 1 mois' }));
  await expect(page.getByRole('heading', { level: 1, name: 'Mois' })).toBeVisible();
  expect(await months()).toContain('2026-09-01');
});

test('a recurring expense: added, changed, paused and deleted', async ({ page, household }, info) => {
  const rules = async () => (await api(household, household.maelle)<RecurringRuleList>('/recurring-transactions')).rules;
  const before = (await rules()).length;
  await signIn(page, household.maelle);
  await page.goto(`/budgets/${household.budgetId}/recurring`);
  await click(page.getByRole('link', { name: 'Ajouter une dépense récurrente' }));
  const panel = page.getByRole('dialog');
  await panel.getByLabel('Libellé').fill('Canal');
  await panel.getByLabel(/^Montant/).fill('19,99');
  await click(panel.getByRole('group', { name: 'Jour du mois' }).getByRole('button', { name: 'Jour suivant' }));
  await accessible(page);
  await page.screenshot({ path: info.outputPath('recurring.png') });
  await click(panel.getByRole('button', { name: 'Enregistrer' }));
  await expect(panel).toBeHidden();
  const row = page.getByRole('link', { name: /^Canal · 19,99/ });
  await expect(row).toBeVisible();
  await click(row);
  await click(panel.getByRole('switch', { name: 'Active' }));
  await click(panel.getByRole('button', { name: 'Enregistrer' }));
  await expect(row).toContainText('En pause');
  expect((await rules()).find((r) => r.label === 'Canal')).toMatchObject({ dayOfMonth: 6, active: false });
  await click(row);
  await click(panel.getByRole('button', { name: 'Supprimer la règle' }));
  await click(page.getByRole('alertdialog').getByRole('button', { name: 'Supprimer la règle' }));
  await expect(row).toBeHidden();
  expect(await rules()).toHaveLength(before);
});

test('a template and a category: added, renamed, moved and deleted', async ({ page, household }) => {
  await signIn(page, household.maelle);
  await page.goto(`/budgets/${household.budgetId}/months/templates?fromMonth=${NOV}`);
  await page.getByLabel(/^Nom du modèle/).fill('Mois normal');
  await page.keyboard.press('Enter');
  const card = page.getByRole('group', { name: 'Mois normal' });
  await click(card.getByRole('button', { name: 'Renommer' }));
  await page.getByLabel('Renommer « Mois normal »').fill('Mois type');
  await page.keyboard.press('Enter');
  const renamed = page.getByRole('group', { name: 'Mois type' });
  await expect(renamed).toBeVisible();
  await accessible(page);
  await click(renamed.getByRole('button', { name: 'Supprimer' }));
  await click(page.getByRole('alertdialog').getByRole('button', { name: 'Supprimer' }));
  await expect(renamed).toBeHidden();

  const names = async () => (await api(household, household.maelle)<ListCategoriesResponse>('/categories')).categories.sort((a, b) => a.position - b.position).map((c) => c.name);
  await page.goto(`/budgets/${household.budgetId}/months/categories`);
  await page.getByLabel('Nom de la catégorie').fill('Jardin');
  await page.keyboard.press('Enter');
  await click(page.getByRole('button', { name: 'Monter Jardin' }));
  await expect.poll(async () => (await names()).indexOf('Jardin') === (await names()).length - 2).toBe(true);
  await expect(page.getByRole('button', { name: 'Descendre Jardin' })).toBeEnabled();
  await accessible(page);
  expect(await sideways(page)).toBe(0);
  await click(page.getByRole('button', { name: 'Supprimer Jardin' }));
  await click(page.getByRole('alertdialog').getByRole('button', { name: 'Supprimer' }));
  await expect.poll(names).not.toContain('Jardin');
});
