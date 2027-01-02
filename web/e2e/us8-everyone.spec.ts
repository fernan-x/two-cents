import type { Page } from '@playwright/test';
import type { LineView, MonthDetail, MonthTransactionsView } from '@two-cents/shared/contracts';

import { api, call, click, expect, type Household, isDesktop, NOV, plain, signIn, test } from './support/seed';

/** Spec 008: every editor sets everyone's incomes and expenses (its quickstart.md, scenarios 1 to 12 and 15). */
const planOf = (h: Household) => `/budgets/${h.budgetId}/months/${NOV}`;
const url = (h: Household, path: string) => `/v1/budgets/${h.budgetId}/months/${NOV}${path}`;
const month = (h: Household, user = h.fabien) => api(h, user)<MonthDetail>(`/months/${NOV}`);
const section = (page: Page, name: string) => page.getByRole('region', { name });
const ask = (page: Page) => page.getByRole('alertdialog');
const panel = (page: Page) => page.getByRole('dialog', { name: /ligne/ });
const row = (page: Page, name: string) => page.getByRole('link', { name: new RegExp(`^${name}`) });

async function personal(h: Household, label: string, totalMinor = '3000', isPrivate = false): Promise<LineView> {
  await call(h.maelle, 'POST', url(h, '/lines'), { group: 'personal', ownerMembershipId: h.m, kind: 'expense', label, isPrivate, amount: { entry: 'total', totalMinor } });
  return (await month(h, h.maelle)).lines.find((l) => l.label === label)!;
}
const hide = (h: Household, line: LineView) => call(h.maelle, 'PATCH', url(h, `/lines/${line.id}`), { expectedVersion: line.version, isPrivate: true, scope: 'this_month_only' });

test("1, 3, 4 and 15. someone else's incomes: added, changed, in conflict, deleted", async ({ page, context, household: h }) => {
  const other = await context.browser()!.newContext({ viewport: page.viewportSize() });
  const maelle = await other.newPage();
  await maelle.clock.install({ time: '2026-11-16T10:00:00Z' });
  await signIn(maelle, h.maelle);
  await maelle.goto(`${planOf(h)}/income`);
  await signIn(page, h.fabien);
  await page.goto(`${planOf(h)}/income`);

  const theirs = section(page, 'Revenus de Maëlle');
  const add = theirs.getByRole('form', { name: 'Ajouter un revenu · Maëlle' });
  await add.getByLabel('Libellé (facultatif)').fill('Prime');
  await add.getByLabel('Montant (EUR)').fill('150');
  await click(add.getByRole('button', { name: 'Ajouter un revenu' }));
  const bonus = theirs.getByRole('form', { name: 'Prime · Maëlle' });
  await expect(bonus.getByText('Pour Maëlle')).toBeVisible();
  // It reaches the page Maëlle has open.
  const mine = section(maelle, 'Mes revenus').getByRole('form', { name: 'Prime' });
  await expect(mine.getByLabel('Montant (EUR)')).toHaveValue('150,00', { timeout: 5_000 });

  // Both change it: the second is asked.
  await bonus.getByLabel('Montant (EUR)').fill('160');
  await mine.getByLabel('Montant (EUR)').fill('170');
  await click(mine.getByRole('button', { name: 'Enregistrer' }));
  await expect.poll(async () => (await month(h)).incomes.find((i) => i.label === 'Prime')?.amountMinor).toBe('17000');
  await click(bonus.getByRole('button', { name: 'Enregistrer' }));
  await click(page.getByRole('button', { name: 'Garder la mienne' }));
  await expect.poll(async () => (await month(h)).incomes.find((i) => i.label === 'Prime')?.amountMinor).toBe('16000');

  await click(bonus.getByRole('button', { name: 'Supprimer ce revenu' }));
  await expect(ask(page).getByText('Personne concernée : Maëlle')).toBeVisible();
  await click(ask(page).getByRole('button', { name: 'Supprimer ce revenu' }));
  await expect(bonus).toHaveCount(0);
  await maelle.goto(`${planOf(h)}/history`);
  await expect(maelle.getByText(/Fabien a modifié un revenu pour Maëlle/).first()).toBeVisible();
  await other.close();
});

test('2. incomes carried over to a new month: one person confirms for the other', async ({ page, household: h }) => {
  await call(h.fabien, 'POST', `/v1/budgets/${h.budgetId}/months`, { periodStart: '2026-12-01', source: { kind: 'month', monthStart: NOV } });
  await signIn(page, h.fabien);
  await page.goto(`/budgets/${h.budgetId}/months/2026-12-01`);
  const waiting = async () => (await api(h, h.fabien)<MonthDetail>('/months/2026-12-01')).flags.incomesToConfirm;
  await expect(page.getByRole('button', { name: 'Confirmer mes revenus' })).toBeVisible();
  await click(page.getByRole('button', { name: 'Confirmer les revenus pour Maëlle' }));
  await expect.poll(waiting).toEqual([h.f]);
  await expect(page.getByRole('button', { name: 'Confirmer les revenus pour Maëlle' })).toHaveCount(0);
});

test("5 and 8. someone else's personal line: added, changed, then made private while it is open", async ({ page, household: h }) => {
  await signIn(page, h.fabien);
  await page.goto(planOf(h));
  await click(page.getByRole('link', { name: /^Ajouter une ligne dans DI de Maëlle/ }));
  await expect(panel(page).getByRole('radio', { name: 'Maëlle' })).toBeChecked();
  await expect(panel(page).getByRole('switch', { name: /^Ligne privée/ })).toHaveCount(0);
  await panel(page).getByLabel('Libellé').fill('Poterie');
  await panel(page).getByLabel(/^Total \(EUR/).fill('45');
  await click(panel(page).getByRole('button', { name: 'Enregistrer' }));
  await expect(row(page, 'Poterie')).toBeVisible();
  const line = (await month(h)).lines.find((l) => l.label === 'Poterie')!;
  expect(line).toMatchObject({ ownerMembershipId: h.m, isPrivate: false, totalMinor: '4500' });

  await click(row(page, 'Poterie'));
  await expect(panel(page).getByText('Pour Maëlle')).toBeVisible();
  await panel(page).getByLabel('Libellé').fill('Poterie du mardi');
  await hide(h, line);
  await click(panel(page).getByRole('button', { name: 'Enregistrer' }));
  await expect(page.getByText('Cette ligne a été supprimée ou rendue privée. Rien n’a été enregistré.')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(panel(page)).toHaveCount(0);
  await expect(page.getByText(/Poterie/)).toHaveCount(0);
});

test("6. moving someone else's lines leaves their private one alone", async ({ page, household: h }) => {
  await personal(h, 'Alpha');
  await personal(h, 'Secret', '1000', true);
  await personal(h, 'Omega');
  const order = async () => (await month(h, h.maelle)).lines.filter((l) => l.ownerMembershipId === h.m).sort((a, b) => a.position - b.position).map((l) => l.label);
  const before = await order();
  await signIn(page, h.fabien);
  await page.goto(planOf(h));
  await click(page.getByRole('button', { name: 'Organiser' }));
  await expect(page.getByText('Secret')).toHaveCount(0);
  await click(page.getByRole('button', { name: 'Monter Omega' }));
  await expect.poll(async () => (await order()).indexOf('Omega')).toBeLessThan(before.indexOf('Omega'));
  expect((await order()).indexOf('Secret')).toBe(before.indexOf('Secret'));
});

test("10 and 11. an expense on someone else's line: last in the list, paid by them, kept when refused", async ({ page, context, household: h }) => {
  const sport = await personal(h, 'Tir à l’arc');
  await signIn(page, h.fabien);
  await expect(page.getByRole('link', { name: /^Dépensé :/ })).toBeVisible();
  const record = async (label: string) => {
    await click(page.getByRole('link', { name: 'Ajouter une dépense' }));
    await page.getByLabel('Montant').fill('12');
    await page.keyboard.press('Enter');
    await page.getByLabel('Libellé').fill(label);
    const lines = page.getByRole('group', { name: 'Ligne du budget' });
    await expect(lines.getByRole('button', { name: /^Tir à l’arc/ })).toHaveCount(0);
    await click(lines.getByRole('button', { name: 'Toutes…' }));
    await click(lines.getByRole('button', { name: 'Tir à l’arc · Maëlle' }));
    await expect(page.getByRole('group', { name: 'Payé par' }).getByRole('button', { name: 'Maëlle' })).toHaveAttribute('aria-pressed', 'true');
    await click(page.getByRole('button', { name: 'Enregistrer' }));
    await expect(page.getByRole('dialog', { name: 'Nouvelle dépense' })).toBeHidden();
  };
  await record('Piscine');
  const sent = async () => (await api(h, h.maelle)<MonthTransactionsView>(`/months/${NOV}/transactions`)).transactions.flatMap((t) => (t.private ? [] : [t]));
  await expect.poll(async () => (await sent()).find((t) => t.label === 'Piscine')?.payer).toEqual({ kind: 'member', membershipId: h.m });

  await context.setOffline(true);
  await record('Tennis');
  await hide(h, sport);
  await context.setOffline(false);
  await click(page.getByRole('link', { name: /résoudre/i }));
  await expect(page.getByRole('heading', { name: 'Tennis' })).toBeVisible();
  await expect(page.getByText('Seule la personne concernée peut faire cela sur cette ligne.')).toBeVisible();
  expect((await sent()).some((t) => t.label === 'Tennis')).toBe(false);
});

test('12. a recurring expense on a private line is nowhere for the other person', async ({ page, household: h }) => {
  const gift = await personal(h, 'Bague cachée', '5000', true);
  await call(h.maelle, 'POST', `/v1/budgets/${h.budgetId}/recurring-transactions`, {
    label: 'Orfèvre du coin', amountMinor: '5000', dayOfMonth: 5, payer: { kind: 'member', membershipId: h.m }, paymentMethod: 'personal_card', seriesId: gift.seriesId, startsOn: '2026-12-01',
  });
  await signIn(page, h.fabien);
  for (const path of ['/recurring', `/months/${NOV}/history`, `/months/${NOV}`]) {
    await page.goto(`/budgets/${h.budgetId}${path}`);
    await page.waitForLoadState('networkidle');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(plain(await page.locator('body').textContent())).not.toMatch(/Orfèvre|Bague/);
  }
});

test('a viewer has nothing to change', async ({ page, household: h }) => {
  await personal(h, 'Tir à l’arc');
  await signIn(page, h.victor);
  await page.goto(`${planOf(h)}/income`);
  await expect(section(page, 'Revenus de Maëlle')).toBeVisible();
  await expect(page.getByRole('form')).toHaveCount(0);
  await page.goto(planOf(h));
  await expect(page.getByText('Tir à l’arc').first()).toBeVisible();
  await expect(row(page, 'Tir à l’arc')).toHaveCount(0);
  await expect(page.getByRole('link', { name: /^Ajouter une ligne/ })).toHaveCount(0);
});

test('keyboard alone: a personal line for someone else, then their income', async ({ page, household: h }) => {
  test.skip(!isDesktop(page), 'a keyboard');
  const { browserName } = test.info().project.use;
  test.skip(browserName === 'webkit', 'Tab skips links unless Safari is set to reach them');
  await signIn(page, h.fabien);
  await page.goto(planOf(h));
  /** Tab until `target` has the focus. */
  const reach = async (target: ReturnType<Page['locator']>) => {
    await expect(target).toBeVisible();
    for (let i = 0; i < 80; i++) {
      if (await target.evaluate((e) => e === document.activeElement)) return;
      await page.keyboard.press('Tab');
    }
    throw new Error('never reached with Tab');
  };
  await reach(page.getByRole('link', { name: /^Ajouter une ligne dans DI de Fabien/ }));
  await page.keyboard.press('Enter');
  await expect(panel(page).getByLabel('Libellé')).toBeFocused();
  await page.keyboard.type('Yoga');
  await reach(panel(page).getByRole('radio', { name: 'Fabien' }));
  await page.keyboard.press('ArrowDown');
  await expect(panel(page).getByRole('radio', { name: 'Maëlle' })).toBeChecked();
  await reach(panel(page).getByLabel(/^Total \(EUR/));
  await page.keyboard.type('20');
  await page.keyboard.press('Enter');
  await expect(row(page, 'Yoga')).toBeVisible();
  expect((await month(h)).lines.find((l) => l.label === 'Yoga')).toMatchObject({ ownerMembershipId: h.m });

  await page.goto(`${planOf(h)}/income`);
  const add = section(page, 'Revenus de Maëlle').getByRole('form', { name: 'Ajouter un revenu · Maëlle' });
  await reach(add.getByLabel('Montant (EUR)'));
  await page.keyboard.type('75');
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await month(h)).incomes.find((i) => i.amountMinor === '7500')?.membershipId).toBe(h.m);
});
