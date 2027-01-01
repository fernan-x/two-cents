import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import type { GoalsView, HabitsView, MonthDetail } from '@two-cents/shared/contracts';

import { api, call, click, euros, expect, isDesktop, NOV, plain, signIn, test } from './support/seed';

/** Goals, the dog, the streak, my settings and the review (T074 to T077). */
const accessible = async (page: Page, { amounts = false } = {}) => {
  for (const toast of await page.locator('[data-sonner-toast]').all()) await expect(toast).toHaveCSS('opacity', '1');
  const axe = new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']);
  // The dashboard's links say "euros" where "€" is shown (Principle V), which this rule refuses: see T088.
  if (amounts) axe.disableRules('label-content-name-mismatch');
  expect((await axe.analyze()).violations).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
};

test('a goal: created with a date and a line, shown on the dashboard, archived, told in the history', async ({ page, household }, info) => {
  const goals = async () => (await api(household, household.maelle)<GoalsView>('/goals')).goals;
  const root = `/budgets/${household.budgetId}`;
  await signIn(page, household.maelle);
  await page.goto(`${root}/goals`);
  await expect(page.getByText(/regardez le bocal se remplir/)).toBeVisible();
  await click(page.getByRole('link', { name: 'Nouvel objectif' }));
  const form = page.getByRole('dialog', { name: 'Nouvel objectif' });
  await form.getByLabel('Nom').fill('Vacances');
  await form.getByLabel('Montant visé').fill('2000');
  await form.getByLabel('Déjà épargné').fill('500');
  await click(form.getByRole('switch', { name: 'Avec une échéance' }));
  await expect(form.getByText('novembre 2027')).toBeVisible();
  await accessible(page);
  await page.screenshot({ path: info.outputPath('goal.png') });
  await click(form.getByRole('button', { name: 'Enregistrer' }));
  await expect(form).toBeHidden();
  const row = page.getByRole('main').getByRole('link', { name: /^Vacances/ });
  await expect(row).toContainText('25 %');
  expect(plain(await row.textContent())).toContain(`${euros('50000')} sur ${euros('200000')}`);
  await accessible(page);
  await page.screenshot({ path: info.outputPath('goals.png') });
  expect(await goals()).toMatchObject([{ name: 'Vacances', targetMinor: '200000', startingMinor: '50000', targetDate: '2027-11-30' }]);

  await page.goto(root);
  await expect(page.getByRole('link', { name: 'Objectifs d’épargne, Voir tout' })).toBeVisible();
  await click(page.getByRole('link', { name: 'Objectifs d’épargne, Voir tout' }));
  await click(row);
  await click(page.getByRole('dialog').getByRole('button', { name: 'Archiver' }));
  await expect(page.getByRole('heading', { name: 'Archivés' })).toBeVisible();
  await click(page.getByRole('link', { name: 'Historique des objectifs' }));
  await expect(page.getByText('Archivé', { exact: true })).toBeVisible();
  await accessible(page);
});

test('the dog: brushed offline, named, and hidden for me only', async ({ page, context, household }, info) => {
  const habits = (user = household.maelle) => api(household, user)<HabitsView>('/habits');
  // The household recorded nothing today: its transactions are of the 10th, recorded on the 16th.
  const root = `/budgets/${household.budgetId}`;
  await signIn(page, household.maelle);
  await page.goto(root);
  const brush = page.getByRole('button', { name: /^(Rien dépensé aujourd’hui : brosser|Brosser) Votre samoyède$/ });
  await expect(brush).toBeVisible();
  await expect(page.locator('[data-testid^=dog-] svg').first()).toBeVisible();
  await accessible(page, { amounts: true });
  await page.screenshot({ path: info.outputPath('dashboard.png'), fullPage: true });
  await context.setOffline(true);
  await click(brush);
  await expect(page.getByText('C’est noté pour aujourd’hui.')).toBeVisible();
  await context.setOffline(false);
  await expect.poll(async () => (await habits()).streak.checkedInToday).toBe(true);

  await click(page.getByRole('link', { name: 'Lui donner un nom' }));
  await page.getByLabel('Son nom').fill('Neige');
  // The whole label is the target; the radio itself is not drawn.
  if (info.project.name.startsWith('webkit')) await page.getByRole('radio', { name: 'Bleu' }).focus().then(() => page.keyboard.press('Space'));
  else await page.getByText('Bleu').click();
  await expect(page.getByRole('radio', { name: 'Bleu' })).toBeChecked();
  await accessible(page);
  await page.screenshot({ path: info.outputPath('mascot.png') });
  await click(page.getByRole('button', { name: 'Enregistrer' }));
  await expect(page.getByText(/^Neige /).first()).toBeVisible();
  expect((await habits(household.fabien)).mascot).toEqual({ name: 'Neige', collar: 'blue' });

  await page.goto(`${root}/settings`);
  const dog = page.getByRole('switch', { name: 'Samoyède' });
  await click(dog);
  await expect(dog).not.toBeChecked();
  // Notifications come with US6: the switch must not pretend.
  const nudges = page.getByRole('switch', { name: /^Un petit rappel par jour/ });
  await click(nudges);
  await expect(page.getByText('Les notifications ne sont pas encore disponibles sur le web.')).toBeVisible();
  await expect(nudges).not.toBeChecked();
  await accessible(page);
  await page.screenshot({ path: info.outputPath('settings.png'), fullPage: true });
  await page.goto(root);
  await expect(page.getByText(/jours? de suite, ensemble/)).toBeVisible();
  await expect(page.locator('[data-testid^=dog-]')).toHaveCount(0);
  expect((await habits(household.fabien)).preferences.mascot).toBe(true);
});

test('the dog stays still when motion is reduced', async ({ page, household }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await signIn(page, household.maelle);
  await page.goto(`/budgets/${household.budgetId}/mascot`);
  await expect(page.locator('.dog-moves > svg').first()).toBeVisible();
  expect(await page.evaluate(() => document.querySelector('.dog-moves')!.getAnimations({ subtree: true }).length)).toBe(0);
});

test('the review: read together, adjusted, kept after a reload, listed before closing', async ({ page, household }, info) => {
  const month = await api(household, household.maelle)<MonthDetail>(`/months/${NOV}`);
  const courses = month.lines.find((l) => l.label === 'Courses')!;
  await call(household.fabien, 'PATCH', `/v1/budgets/${household.budgetId}/months/${NOV}/lines/${courses.id}`, { expectedVersion: courses.version, isEnvelope: true });
  await signIn(page, household.maelle);
  await page.goto(`/budgets/${household.budgetId}/months/${NOV}/review`);
  await expect(page.getByRole('heading', { name: 'Ce qui s’est bien passé' })).toBeVisible();
  const next = page.getByRole('button', { name: 'Continuer' });
  await click(next);
  await expect(page.getByRole('heading', { name: 'Ce qui a bougé' })).toBeFocused();
  await expect(page.getByText(/^Cadeau surprise/)).toBeVisible();
  await accessible(page);
  await page.screenshot({ path: info.outputPath('drifted.png') });
  await click(next);
  await click(page.getByRole('button', { name: 'Voir toutes les lignes' }));
  await page.getByRole('textbox', { name: 'Courses' }).fill('612');
  await accessible(page);
  await page.waitForTimeout(700); // Saved figures are written every half second.
  await page.reload();
  await expect(page.getByRole('textbox', { name: 'Courses' })).toHaveValue('612');
  await click(next);
  await expect(page.getByText(/^Courses : .* → 612,00/)).toBeVisible();
  await expect(page.getByText('Novembre 2026 sera clôturé.')).toBeVisible();
  await accessible(page);
  await page.screenshot({ path: info.outputPath('confirm.png') });
  expect((await api(household, household.maelle)<MonthDetail>(`/months/${NOV}`)).month.status).toBe('active');
  if (isDesktop(page)) expect((await page.getByRole('button', { name: 'Clôturer le mois' }).boundingBox())!.width).toBeLessThan(700);
});
