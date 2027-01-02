import type { Page } from '@playwright/test';
import type { MembersResponse, MonthDetail, MonthTransactionsView } from '@two-cents/shared/contracts';

import { api, call, expect, type Household, NOV, signIn, test } from './seed';

export type Check = (page: Page, address: string) => Promise<string[]>;
const SIGNED_OUT = ['/welcome', '/login', '/sign-up', '/forgot-password', '/l/reset?t=x', '/l/confirm?t=x', '/l/link?t=x', '/l/cancel-deletion?t=x'];

/** Every address of specs/007-web-app/contracts/parity.md, by group. */
async function addresses(h: Household): Promise<Record<string, string[]>> {
  const get = api(h, h.fabien);
  const root = `/budgets/${h.budgetId}`;
  const month = `${root}/months/${NOV}`;
  const { lines } = await get<MonthDetail>(`/months/${NOV}`);
  const { members } = await get<MembersResponse>('/members');
  const { transactions } = await get<MonthTransactionsView>(`/months/${NOV}/transactions`);
  await call(h.fabien, 'POST', `/v1/budgets/${h.budgetId}/goals`, { name: 'Vacances', targetMinor: '200000', startingMinor: '50000' });
  // Someone else's, which every editor may change (spec 008).
  const sport = lines.find((l) => l.ownerMembershipId === h.m)!.id;
  const courses = lines.find((l) => l.label === 'Courses')!.id;
  const spent = encodeURIComponent('{"type":"spent"}');
  return {
    month: [root, `${root}/breakdown?figure=${spent}`, `${root}/menu`, `${root}/months`, month, `${month}/line?lineId=${courses}`, `${month}/line?lineId=${sport}`, `${month}/line?group=personal&owner=${h.m}`, `${month}/income`, `${month}/history`, `${root}/months/new`, `${month}/tracking`, `${month}/envelope/${courses}`, `${month}/review`],
    transactions: [`${root}?add=1`, `${root}/transactions/pending`, `${month}/transactions`, `${root}/transactions/${transactions[0].id}`, `${root}/transactions/import`, `${root}/recurring`, `${root}/recurring/edit`, `${root}/months/import`, `${root}/months/categories`, `${root}/months/templates`, `${root}/share?month=${NOV}`, `${root}/income`],
    household: [`${root}/goals`, `${root}/goals/edit`, `${root}/goals/history`, `${root}/mascot`, `${root}/members`, `${root}/members/${members[0].membershipId}`, `${root}/members/history`, `${root}/members/invite`, `${root}/settings`, `${root}/settings/delete`],
    account: ['/settings', '/settings/sessions', '/settings/profile', '/settings/export', '/settings/delete-account', '/budgets/new', '/budgets/picker', '/onboarding/choose', '/onboarding/join-code', '/i/ABCD2345', '/nothing-here'],
  };
}

async function open(page: Page, address: string): Promise<void> {
  await page.goto(address);
  await expect(page.getByRole('heading').or(page.getByRole('dialog')).first()).toBeVisible();
  await expect(page.getByText('Chargement…')).toHaveCount(0);
  await page.waitForLoadState('networkidle');
  // A redirection would check another page in its place.
  expect(new URL(page.url()).pathname).toBe(address.split('?')[0]);
}

/** One test per group of addresses, in `colorSchemes`, each page being checked by `check`. */
export function everyScreen(colorSchemes: ('light' | 'dark')[], check: Check): void {
  for (const colorScheme of colorSchemes) {
    const visit = async (page: Page, list: string[]) => {
      const found: string[] = [];
      for (const address of list) {
        await open(page, address);
        found.push(...(await check(page, address)).map((what) => `${address}: ${what}`));
        await page.screenshot({ path: test.info().outputPath(`${address.replace(/[0-9a-f-]{36}/g, 'x').replace(/[^a-z]+/gi, '_')}.png`) });
      }
      expect(found).toEqual([]);
    };
    test(`signed out, ${colorScheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
      await visit(page, SIGNED_OUT);
    });
    for (const group of ['month', 'transactions', 'household', 'account'])
      test(`${group}, ${colorScheme}`, async ({ page, household }) => {
        await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
        const all = await addresses(household);
        // The owner: some addresses are theirs alone.
        await signIn(page, household.fabien);
        await visit(page, all[group]);
      });
  }
}

/** What sticks out on the right once the layout has settled. */
export async function sideways(page: Page): Promise<string[]> {
  const extra = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  await expect.poll(extra, { timeout: 2_000 }).toBeLessThanOrEqual(0).catch(() => undefined);
  if ((await extra()) <= 0) return [];
  return page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const out = [...document.querySelectorAll('body *')].filter((e) => e.getBoundingClientRect().right > width + 1);
    return [`scrolls sideways at ${width} px: ${out.map((e) => e.outerHTML.slice(0, 140)).slice(-2).join(' ')}`];
  });
}
