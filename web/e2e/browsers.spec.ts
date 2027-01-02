import { expect, signIn, test } from './support/seed';

const TOO_OLD = /Votre navigateur est trop ancien/;
const NO_SCRIPT = /Two Cents a besoin de JavaScript/;

/** What browsers outside FR-060 see. */
test('a supported browser never sees the message', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Se connecter' })).toBeVisible();
  await expect(page.getByText(TOO_OLD)).toBeHidden();
  await expect(page.getByText(NO_SCRIPT)).toBeHidden();
});

test('a browser without the styles we need is told to update', async ({ page }) => {
  // The same page, as read by a browser to which `color-mix` means nothing.
  await page.route('**/*', async (route) => {
    if (route.request().resourceType() !== 'document') return route.continue();
    const response = await route.fetch();
    return route.fulfill({ response, body: (await response.text()).replace('color-mix(in lab, red, red)', 'unknown-function(red)') });
  });
  await page.goto('/');
  await expect(page.getByText(TOO_OLD)).toBeVisible();
  await expect(page.getByText(/Your browser is too old/)).toBeVisible();
});

test.describe('without scripts', () => {
  test.use({ javaScriptEnabled: false, context: async ({ browser }, use) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    await use(context);
    await context.close();
  } });
  test('the page says that scripts are needed', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText(NO_SCRIPT)).toBeVisible();
    await expect(page.getByText(TOO_OLD)).toBeHidden();
  });
});

test('the first screens load neither the spreadsheet, PDF and picture tools nor the sign-in scripts', async ({ page, household }) => {
  const scripts: Promise<{ url: string; text: string }>[] = [];
  page.on('response', (r) => {
    if (r.request().resourceType() === 'script') scripts.push(r.text().then((text) => ({ url: r.url(), text })));
  });
  await signIn(page, household.maelle);
  await expect(page.getByRole('link', { name: /^Dépensé :/ })).toBeVisible();
  const loaded = await Promise.all(scripts);
  expect(loaded.length).toBeGreaterThan(5);
  expect(loaded.filter((s) => !s.url.startsWith('http://localhost:4173/')).map((s) => s.url)).toEqual([]);
  // Words that only those libraries contain.
  expect(loaded.filter((s) => /SheetJS|biff|PDFDocument|fontEmbedCSS/.test(s.text)).map((s) => s.url)).toEqual([]);
});
