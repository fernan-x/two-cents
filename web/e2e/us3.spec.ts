import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import type { MonthDetail } from '@two-cents/shared/contracts';

import { api, call, click, euros, expect, type Household, isDesktop, NOV, plain, signIn, test } from './support/seed';

/** Quickstart scenarios 11 to 13: plan the month, alone or together. */
const DEC = '2026-12-01';
const planOf = (h: Household, start = NOV) => `/budgets/${h.budgetId}/months/${start}`;
const line = (page: Page, name: string) => page.getByRole('link', { name: new RegExp(`^${name}`) });
const panel = (page: Page) => page.getByRole('dialog', { name: /la ligne|Nouvelle ligne/ });
/** What a member has left, as the plan shows it. */
const left = (page: Page, name: string) =>
  isDesktop(page) ? page.locator('thead th').filter({ hasText: name }) : page.locator('main [role=group]').filter({ has: page.getByText(name, { exact: true }) }).last();
const month = (h: Household, start = NOV) => api(h, h.fabien)<MonthDetail>(`/months/${start}`);
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

async function openPlan(page: Page, h: Household, user = h.fabien, start = NOV) {
  await signIn(page, user);
  await page.goto(planOf(h, start));
  await expect(page.getByRole('heading', { level: 1, name: /2026$/ })).toBeVisible();
}
async function setShare(page: Page, name: string, value: string) {
  await panel(page).getByLabel(/^Total \(EUR/).fill('');
  await panel(page).getByLabel(`Part de ${name} (EUR)`).fill(value);
}

test('11. Décembre from Novembre, three lines edited, totals following the typing', async ({ page, household }) => {
  await signIn(page, household.fabien);
  await page.goto(`/budgets/${household.budgetId}/months`);
  await click(page.getByRole('link', { name: 'Nouveau mois', exact: true }));
  const dialog = page.getByRole('dialog', { name: 'Nouveau mois' });
  await click(dialog.getByRole('radio', { name: 'Décembre 2026' }));
  await expect(dialog.getByRole('radio', { name: 'Décembre 2026' })).toBeChecked();
  await click(dialog.getByRole('button', { name: 'Créer le mois' }));
  await expect(page.getByRole('heading', { level: 1, name: 'Décembre 2026' })).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`${planOf(household, DEC)}$`));

  for (const [name, maelle] of [['Loyer', '900'], ['Courses', '120,5'], ['Chats', '5']] as const) {
    await click(line(page, name));
    await expect(panel(page)).toBeVisible();
    const before = plain(await left(page, 'Maëlle').textContent());
    await setShare(page, 'Maëlle', maelle);
    // The plan stays in sight beside the form on a desktop, and follows.
    if (isDesktop(page)) {
      await expect.poll(async () => plain(await left(page, 'Maëlle').textContent())).not.toBe(before);
      const [table, form] = [(await page.getByRole('region', { name: 'Plan du mois, par membre', includeHidden: true }).boundingBox())!, (await panel(page).boundingBox())!];
      expect(table.x + table.width).toBeLessThanOrEqual(form.x);
    }
    const preview = panel(page).getByRole('group', { name: 'Reste à vivre après cette modification' });
    const shown = plain(await preview.getByText('€').nth(0).textContent());
    await click(panel(page).getByRole('button', { name: 'Enregistrer' }));
    await click(page.getByRole('button', { name: 'À partir de ce mois' }));
    await expect(panel(page)).toBeHidden();
    // What was shown while typing is what the server works out.
    const first = (await month(household, DEC)).summary.members[0]!;
    expect(euros(first.whatsLeftMinor)).toBe(shown);
  }
  const saved = await month(household, DEC);
  const share = (label: string) => saved.lines.find((l) => l.label === label)!.shares.find((s) => s.membershipId === household.m)!.amountMinor;
  expect([share('Loyer'), share('Courses'), share('Chats')]).toEqual(['90000', '12050', '500']);
  for (const m of saved.summary.members) await expect.poll(async () => plain(await left(page, m.membershipId === household.m ? 'Maëlle' : 'Fabien').textContent())).toContain(euros(m.whatsLeftMinor));
});

test('12. a half-filled line survives crossing 1024 px both ways, and leaving asks first', async ({ page, household }) => {
  await openPlan(page, household);
  await click(page.getByRole('link', { name: /Ajouter une ligne dans Communes exceptionnelles/ }));
  await panel(page).getByLabel('Libellé').fill('Ampoules');
  await panel(page).getByLabel('Part de Maëlle (EUR)').fill('12,5');
  for (const width of [1280, 600, 1100, 375]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(panel(page).getByLabel('Libellé')).toHaveValue('Ampoules');
    await expect(panel(page).getByLabel('Part de Maëlle (EUR)')).toHaveValue('12,5');
    expect(await sideways(page)).toBeLessThanOrEqual(0);
  }
  const question = page.getByRole('alertdialog', { name: 'Quitter sans enregistrer ?' });
  await page.goBack();
  await click(question.getByRole('button', { name: 'Continuer la saisie' }));
  await expect(question).toBeHidden();
  await expect(panel(page).getByLabel('Libellé')).toHaveValue('Ampoules');
  await expect(page).toHaveURL(/\/line\?/);
  await page.keyboard.press('Escape');
  await click(question.getByRole('button', { name: 'Quitter' }));
  await expect(panel(page)).toBeHidden();
  await expect(page).toHaveURL(new RegExp(`${planOf(household)}$`));
});

test('13. both edit the same line: the second sees the newer value and chooses', async ({ page, household }) => {
  await openPlan(page, household, household.maelle);
  const courses = (await month(household)).lines.find((l) => l.label === 'Courses')!;
  const theirs = (amountMinor: string, expectedVersion: number) =>
    call(household.fabien, 'PATCH', `/v1/budgets/${household.budgetId}/months/${NOV}/lines/${courses.id}`, {
      expectedVersion,
      scope: 'this_month_only',
      split: { mode: 'custom' },
      amount: { entry: 'shares', shares: [{ membershipId: household.m, amountMinor }, { membershipId: household.f, amountMinor }] },
    });
  const total = async () => (await month(household)).lines.find((l) => l.id === courses.id)!.totalMinor;

  await click(line(page, 'Courses'));
  await setShare(page, 'Maëlle', '111');
  await theirs('20000', courses.version);
  // Time enough for the month to be refreshed behind the form.
  await page.clock.runFor(5000);
  await expect(panel(page).getByLabel('Part de Maëlle (EUR)')).toHaveValue('111');
  await click(panel(page).getByRole('button', { name: 'Enregistrer' }));
  await click(page.getByRole('button', { name: 'Ce mois-ci uniquement' }));
  const question = page.getByRole('alertdialog', { name: /Modifié par quelqu'un d'autre/ });
  await expect(question).toContainText(/Valeur actuelle : Courses — 400,00/);
  await click(question.getByRole('button', { name: 'Garder la leur' }));
  await expect(panel(page)).toBeHidden();
  expect(await total()).toBe('40000');

  await click(line(page, 'Courses'));
  await setShare(page, 'Maëlle', '111');
  await theirs('15000', (await month(household)).lines.find((l) => l.id === courses.id)!.version);
  await click(panel(page).getByRole('button', { name: 'Enregistrer' }));
  await click(page.getByRole('button', { name: 'Ce mois-ci uniquement' }));
  await click(question.getByRole('button', { name: 'Garder la mienne' }));
  await expect(panel(page)).toBeHidden();
  expect(await total()).toBe(String(11100 + 20000));
});

test("the partner's change appears within 5 seconds", async ({ page, household }) => {
  await openPlan(page, household, household.maelle);
  await expect(line(page, 'Loyer')).toBeVisible();
  await call(household.fabien, 'POST', `/v1/budgets/${household.budgetId}/months/${NOV}/lines`, {
    group: 'one_off_shared',
    kind: 'expense',
    label: 'Plombier',
    split: { mode: 'equal' },
    amount: { entry: 'total', totalMinor: '9000' },
  });
  await expect(line(page, 'Plombier')).toBeVisible({ timeout: 5000 });
});

test('incomes, status and history of a month', async ({ page, household }) => {
  await openPlan(page, household);
  await click(page.getByRole('link', { name: 'Gérer les revenus' }));
  const salary = page.getByRole('region', { name: 'Mes revenus' }).getByRole('form', { name: 'Salaire' });
  await salary.getByLabel('Montant (EUR)').fill('3000,5');
  await click(salary.getByRole('button', { name: 'Enregistrer' }));
  await expect.poll(async () => (await month(household)).incomes.some((i) => i.amountMinor === '300050')).toBe(true);
  await expect(page.getByText('Revenus de Maëlle')).toBeVisible();
  await click(page.getByRole('link', { name: 'Retour' }));
  await click(page.getByRole('button', { name: 'Clôturer le mois' }));
  await click(page.getByRole('alertdialog').getByRole('button', { name: 'Confirmer' }));
  await expect(page.getByText('Clôturé', { exact: true })).toBeVisible();
  await expect(line(page, 'Loyer')).toHaveCount(0);
  await click(page.getByRole('link', { name: 'Historique des modifications' }));
  await expect(page.getByText('Fabien a clôturé le mois')).toBeVisible();
  expect(plain(await page.getByText(/Fabien a modifié son revenu/).first().textContent())).toBe('Fabien a modifié son revenu de 2 990,00 € à 3 000,50 €');
});

test.describe('with six members', () => {
  test.use({ contributors: 6 });
  test('every figure can be reached and the page never scrolls sideways', async ({ page, household }) => {
    await openPlan(page, household);
    for (const width of isDesktop(page) ? [1024, 1440] : [320, 375]) {
      await page.setViewportSize({ width, height: 800 });
      await expect(left(page, 'Tom')).toBeAttached();
      expect(await sideways(page), String(width)).toBeLessThanOrEqual(0);
      await left(page, 'Tom').scrollIntoViewIfNeeded();
      await expect(left(page, 'Tom')).toBeInViewport();
      if (width < 1024) continue;
      // Scrolled to the far right and down: names and what's left stay in sight.
      await page.getByRole('region', { name: 'Plan du mois, par membre' }).evaluate((e) => e.scrollTo(e.scrollWidth, e.scrollHeight / 2));
      const inSight = (selector: string) =>
        page.locator(selector).evaluateAll((cells) => cells.some((c) => {
          const r = c.getBoundingClientRect();
          const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
          return !!top && c.contains(top);
        }));
      expect(await inSight('thead th:last-child')).toBe(true);
      expect(await inSight('tbody th[scope=row]')).toBe(true);
    }
  });
});

for (const colorScheme of ['light', 'dark'] as const)
  test(`no accessibility violation and no sideways scrolling, ${colorScheme}`, async ({ page, household }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await openPlan(page, household);
    const check = async (name: string) => {
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      expect(violations.map((v) => `${name}: ${v.id} ${v.nodes.map((n) => `${n.target.join(' ')} ${n.any[0]?.message ?? ''}`).join(' | ')}`)).toEqual([]);
      expect(await sideways(page), name).toBeLessThanOrEqual(0);
    };
    await expect(line(page, 'Loyer')).toBeVisible();
    await check('plan');
    await click(line(page, 'Loyer'));
    await expect(panel(page)).toBeVisible();
    await check('line');
    for (const path of ['/income', '/history', '/../new', '/..']) {
      await page.goto(new URL(planOf(household) + path, 'http://x').pathname);
      await expect(path === '/../new' ? page.getByRole('dialog', { name: 'Nouveau mois' }) : page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(page.getByText('Chargement…')).toHaveCount(0);
      await check(path);
    }
  });
