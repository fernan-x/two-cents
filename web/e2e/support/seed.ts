import { test as base, type BrowserContext, expect, type Locator, type Page } from '@playwright/test';
import { randomInt } from 'node:crypto';

const CONTROL = 'http://127.0.0.1:4174';
const ORIGIN = 'http://localhost:4173';
/** The server's clock starts there too: Novembre 2026 is the current month. */
export const NOW = '2026-11-16T10:00:00Z';
export const NOV = '2026-11-01';
export const PASSWORD = 'un mot de passe solide';

interface User {
  email: string;
  token: string;
  firstName: string;
}
export interface Household {
  budgetId: string;
  fabien: User;
  maelle: User;
  victor: User;
  olivia: User;
  /** Membership ids of Fabien and Maëlle. */
  f: string;
  m: string;
}

export const mails = async (to: string): Promise<{ subject: string; text?: string; html?: string }[]> =>
  (await fetch(`${CONTROL}/mail?to=${encodeURIComponent(to)}`)).json();

/** The path of the link of the last mail sent to `to`. */
export async function mailedLink(to: string, path: string): Promise<string> {
  let found: string | undefined;
  await expect
    .poll(async () => {
      const text = JSON.stringify(await mails(to));
      found = [...text.matchAll(/https?:\/\/[^"\s<>\\]+/g)].map((m) => m[0]).filter((u) => u.includes(path)).at(-1);
      return found;
    })
    .toBeTruthy();
  const url = new URL(found!);
  return url.pathname + url.search;
}

export const newHousehold = async (contributors = 2): Promise<Household> => (await fetch(`${CONTROL}/household?members=${contributors}`)).json();

/** Each test has its own household, and its own address for the sign-in limits. */
export const test = base.extend<{ household: Household; /** Members who contribute: Maëlle, Fabien and more. */ contributors: number }>({
  contributors: [2, { option: true }],
  household: async ({ contributors }, use) => use(await newHousehold(contributors)),
  context: async ({ context }, use) => {
    await context.setExtraHTTPHeaders({ 'X-Forwarded-For': `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}` });
    await context.clock.install({ time: NOW });
    // Anything the security policy refuses fails the test, whatever the journey.
    const refused: string[] = [];
    await context.exposeFunction('policyRefused', (what: string) => refused.push(what));
    await context.addInitScript(() =>
      document.addEventListener('securitypolicyviolation', (e) =>
        (window as unknown as { policyRefused(what: string): void }).policyRefused(`${e.violatedDirective} ${e.blockedURI} ${e.sourceFile}:${e.lineNumber}`),
      ),
    );
    await use(context);
    expect(refused).toEqual([]);
  },
});
export { expect };

export async function signIn(page: Page, user: { email: string }): Promise<void> {
  await page.goto('/login');
  await page.getByLabel('E-mail').fill(user.email);
  await page.getByLabel('Mot de passe', { exact: true }).fill(PASSWORD);
  await page.keyboard.press('Enter');
  await expect(page).not.toHaveURL(/\/(login|welcome)/);
}

/**
 * A click. Playwright's WebKit misplaces the mouse on this macOS, even on a page with a single button,
 * so there the control is focused and activated without it; everywhere else the click is real.
 */
export async function click(target: Locator): Promise<void> {
  const browser = target.page().context().browser()?.browserType().name();
  if (browser !== 'webkit' || process.platform !== 'darwin') return target.click();
  await expect(target).toBeEnabled();
  await target.focus();
  await target.dispatchEvent('click');
}

export const isDesktop = (page: Page) => (page.viewportSize()?.width ?? 0) >= 1024;
/** Amounts are written with no-break spaces. */
export const plain = (s: string | null) => (s ?? '').replace(/\s/g, ' ').trim();
/** An amount in cents as French writes it, worked out apart from the app's own code. */
export const euros = (minor: string): string =>
  plain(new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(Number(minor) / 100));

/** The API as another device of `user` would use it. */
export async function call<T>(user: User, method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${ORIGIN}${path}`, {
    method,
    headers: { Authorization: `Bearer ${user.token}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${await res.text()}`);
  return (res.status === 204 ? undefined : await res.json()) as T;
}
export const api = (household: Household, user: User) => <T>(path: string) => call<T>(user, 'GET', `/v1/budgets/${household.budgetId}${path}`);

export const tabs = (context: BrowserContext, n: number) => Promise.all(Array.from({ length: n }, () => context.newPage()));
