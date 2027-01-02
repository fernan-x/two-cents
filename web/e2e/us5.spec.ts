import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import type { MonthDetail } from '@two-cents/shared/contracts';
import { readFileSync } from 'node:fs';

import { api, call, click, expect, type Household, NOV, signIn, test } from './support/seed';

/** Scenarios 17 and 18 of quickstart.md; 16 is in us5-files.spec.ts. */
const SECRET = 'Montre pour Maëlle';
async function secret(h: Household) {
  await call(h.fabien, 'POST', `/v1/budgets/${h.budgetId}/months/${NOV}/lines`, {
    label: SECRET, kind: 'expense', group: 'personal', ownerMembershipId: h.f, isPrivate: true, amount: { entry: 'total', totalMinor: '12345' },
  });
}

/** What the picture holds: its size, and how many of its points are not the background. */
const drawn = (page: Page, png: Buffer) =>
  page.evaluate(async (base64) => {
    const bitmap = Object.assign(new Image(), { src: `data:image/png;base64,${base64}` });
    await bitmap.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: bitmap.width, height: bitmap.height });
    const context = canvas.getContext('2d')!;
    context.drawImage(bitmap, 0, 0);
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
    let dark = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i] + data[i + 1] + data[i + 2] < 300 && data[i + 3] > 200) dark++;
    return { width: canvas.width, height: canvas.height, dark: dark / (canvas.width * canvas.height) };
  }, png.toString('base64'));

test('17. Novembre shared as an image and a PDF, private lines only as an amount', async ({ page, household }, info) => {
  await secret(household);
  await page.addInitScript(() => Object.defineProperty(navigator, 'canShare', { value: () => false }));
  await signIn(page, household.fabien);
  await page.goto(`/budgets/${household.budgetId}/share?month=${NOV}`);
  const card = page.getByTestId('summary');
  await expect(card.getByText('Novembre 2026')).toBeVisible();
  await expect(card.getByText('Dont privé')).toBeVisible();
  await expect(card).not.toContainText(SECRET);
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()).violations).toEqual([]);
  const file = async (button: string) => {
    const [download] = await Promise.all([page.waitForEvent('download'), click(page.getByRole('button', { name: button }))]);
    const path = info.outputPath(download.suggestedFilename());
    await download.saveAs(path);
    return { name: download.suggestedFilename(), bytes: readFileSync(path) };
  };
  const image = await file('Partager en image');
  expect(image.name).toBe('Novembre 2026.png');
  const box = (await card.boundingBox())!;
  await page.goto('about:blank');
  const picture = await drawn(page, image.bytes);
  expect(Math.abs(picture.width - box.width * 3)).toBeLessThanOrEqual(6);
  expect(Math.abs(picture.height - box.height * 3)).toBeLessThanOrEqual(6);
  expect(picture.dark).toBeGreaterThan(0.005);
  await page.goto(`/budgets/${household.budgetId}/share?month=${NOV}`);
  const pdf = await file('Partager en PDF');
  expect(pdf.name).toBe('Novembre 2026.pdf');
  expect(pdf.bytes.subarray(0, 5).toString()).toBe('%PDF-');
  expect(pdf.bytes.length).toBeGreaterThan(20_000);
});

test('18. a Viewer meets no action that would be refused, and no private label', async ({ page, household }, info) => {
  test.setTimeout(120_000);
  await secret(household);
  const root = `/budgets/${household.budgetId}`;
  const month = await api(household, household.victor)<MonthDetail>(`/months/${NOV}`);
  const refused: string[] = [];
  page.on('response', (r) => void (r.url().includes('/v1/budgets') && r.status() >= 400 && refused.push(`${r.status()} ${r.request().method()} ${new URL(r.url()).pathname} from ${page.url()}`)));
  await signIn(page, household.victor);

  // From the home page, every address the Viewer is offered, once per kind of page.
  const kind = (path: string) => path.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, ':id').replace(/\d{4}-\d{2}-\d{2}/g, ':date');
  const waiting = [root, `${root}/menu?month=${NOV}`];
  const seen = new Map<string, string[]>();
  while (waiting.length) {
    const path = waiting.shift()!;
    if (seen.has(kind(path))) continue;
    await page.goto(path);
    await expect(page.getByRole('heading').first()).toBeVisible();
    await expect(page.getByRole('status').filter({ hasText: 'Chargement' })).toHaveCount(0);
    await expect(page.locator('body')).not.toContainText(SECRET);
    const controls = page.locator('button:not(:disabled), [role=switch]:not(:disabled), input:not(:disabled):not([type=radio])');
    seen.set(kind(path), await controls.evaluateAll((all) => [...new Set(all.map((e) => (e.getAttribute('aria-label') ?? (e as HTMLInputElement).labels?.[0]?.textContent ?? e.textContent ?? '').trim()))]));
    const links = await page.locator('a[href^="/"]').evaluateAll((all) => all.map((a) => a.getAttribute('href')!));
    waiting.push(...links.filter((l) => l.startsWith(root)));
  }
  await info.attach('controls', { body: JSON.stringify(Object.fromEntries(seen), null, 1) });
  if (process.env.SHOW_CONTROLS) console.log(JSON.stringify(Object.fromEntries(seen), null, 1));
  expect(seen.size).toBeGreaterThan(12);
  const changes = /^(Enregistrer|Ajouter|Supprimer|Créer|Valider|Clôturer|Rouvrir|Importer|Inviter|Révoquer|Renvoyer|Archiver|Modifier|Retirer|Confirmer|Payé|Brosser|Rien dépensé|Réveiller|J’ai viré|Utiliser)/;
  for (const [path, names] of seen) expect(names.filter((n) => changes.test(n)), path).toEqual([]);

  // Addresses only offered to the others: refused kindly or left, and nothing is sent.
  const line = month.lines.find((l) => !l.isPrivate)!.id;
  for (const path of [`${root}?add=1`, `${root}/goals/edit`, `${root}/months/${NOV}/line?lineId=${line}`, `${root}/months/${NOV}/line`, `${root}/months/${NOV}/income`, `${root}/months/${NOV}/review`, `${root}/months/new`, `${root}/months/import`, `${root}/transactions/import`, `${root}/recurring/edit`, `${root}/members/invite`, `${root}/settings/delete`]) {
    await page.goto(path);
    await expect(page.getByRole('heading').first()).toBeVisible();
    await expect(page.getByRole('status').filter({ hasText: 'Chargement' })).toHaveCount(0);
    const names = await page.locator('button:not(:disabled)').evaluateAll((all) => all.map((e) => (e.getAttribute('aria-label') ?? e.textContent ?? '').trim()));
    expect.soft(names.filter((n) => changes.test(n)), path).toEqual([]);
  }
  expect(refused).toEqual([]);
});

test('the other member never reads a private label', async ({ page, household }) => {
  await secret(household);
  await signIn(page, household.maelle);
  const month = `/budgets/${household.budgetId}/months/${NOV}`;
  for (const path of [`/budgets/${household.budgetId}`, month, `${month}/tracking`, `${month}/transactions`, `${month}/history`, `${month}/review`, `/budgets/${household.budgetId}/share?month=${NOV}`]) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('status').filter({ hasText: 'Chargement' })).toHaveCount(0);
    // Fabien's line is there, as an amount only.
    if (path === month || path.includes('share')) await expect(page.locator('body')).toContainText(/privé/i);
    await expect(page.locator('body')).not.toContainText(SECRET);
  }
});
