import { screen, within } from '@testing-library/react';
import { type Role } from '@two-cents/shared/contracts';

import { BUDGET_ID, budgetDetail } from '@/features/budgets/test-utils';

import { fakeApi, showAs } from '../../test/app';
import { violations } from '../../test/axe';

const ROOT = `/budgets/${BUDGET_ID}`;
const open = async (role: Role = 'member') => {
  fakeApi({
    [`GET /v1/budgets/${BUDGET_ID}`]: { body: budgetDetail(role) },
    'GET /v1/me/budgets': { body: { budgets: [{ id: BUDGET_ID, name: 'Maison', currency: 'EUR', myRole: role, memberCount: 2, lastOpenedAt: null }], recentlyDeleted: [] } },
  });
  const app = showAs({}, `${ROOT}/goals`);
  const nav = await screen.findByRole('navigation', { name: 'Navigation principale' });
  return { ...app, nav };
};
afterEach(() => vi.unstubAllGlobals());

describe('budget shell', () => {
  it.each(['owner', 'viewer'] as const)('a %s has the eight destinations, with the current one marked', async (role) => {
    const { nav } = await open(role);
    const links = within(nav).getAllByRole('link');
    const month = `${ROOT}/months/2026-11-01`;
    expect(links.map((a) => a.getAttribute('href'))).toEqual([ROOT, month, `${month}/tracking`, `${month}/transactions`, `${ROOT}/goals`, `${ROOT}/months`, `${ROOT}/members`, `${ROOT}/settings`]);
    expect(links.filter((a) => a.getAttribute('aria-current')).map((a) => a.getAttribute('href'))).toEqual([`${ROOT}/goals`]);
  });

  it('shows the side navigation from 1024 px and the header below', async () => {
    const { nav } = await open();
    // jsdom has no layout: the classes say it, Playwright checks it at both widths.
    expect(nav.parentElement).toHaveClass('hidden', 'desktop:flex');
    expect(screen.getByRole('banner')).toHaveClass('desktop:hidden');
  });

  it('starts with "skip to content" and has no accessibility violation', async () => {
    await open();
    expect(document.querySelector('a')).toHaveAttribute('href', '#content');
    expect(screen.getByRole('main')).toHaveAttribute('id', 'content');
    expect(await violations()).toEqual([]);
  });
});
