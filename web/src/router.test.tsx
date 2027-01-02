import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { requestedAddress } from '@/auth/requested-address';
import { budgetDetail, BUDGET_ID } from '@/features/budgets/test-utils';
import { pendingInvite } from '@/features/budgets/pending-invite';
import { budgetKeys } from '@/features/budgets/query-keys';
import { queryClient } from '@/query-client';
import { appState } from '@/storage/app-state';
import { storage } from '@/storage/db';

import { fakeApi, refused, showApp, showAs, signedInAs } from '../test/app';
import { violations } from '../test/axe';
import { me } from '../test/fixtures';

const signedOut = { status: 'signedOut' as const, me: null };
const mine = (budgets: unknown[] = [], recentlyDeleted: unknown[] = []) => ({ body: { budgets, recentlyDeleted } });
const summary = { id: BUDGET_ID, name: 'Maison', currency: 'EUR', myRole: 'member', memberCount: 2, lastOpenedAt: '2026-11-01T10:00:00.000Z' };
const h1 = (name: string | RegExp) => screen.findByRole('heading', { level: 1, name });
const type = (label: string | RegExp, value: string) => userEvent.type(screen.getByLabelText(label), value);
const press = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }));

beforeEach(async () => {
  const db = await storage();
  await Promise.all([db.app.clear(), db.queries.clear()]);
  await pendingInvite.clear();
  requestedAddress.clear();
});
afterEach(() => vi.unstubAllGlobals());

describe('who may open what', () => {
  it.each(['/', '/settings', `/budgets/${BUDGET_ID}`, '/onboarding/choose'])('signed out, %s leads to the welcome screen', async (address) => {
    const { at } = showAs(signedOut, address);
    await h1('Two Cents');
    expect(at()).toBe('/welcome');
  });

  it.each(['/welcome', '/login', '/sign-up', '/forgot-password'])('signed in, %s leads home', async (address) => {
    fakeApi({ 'GET /v1/me/budgets': mine() });
    const { at } = showAs({}, address);
    await waitFor(() => expect(at()).toBe('/onboarding/choose'));
  });

  it('an account being deleted only sees how to keep it', async () => {
    const { at } = showAs({ status: 'pendingDeletion', me: { ...me, status: 'pending_deletion', deletionScheduledAt: '2026-11-20T10:00:00.000Z' } }, '/settings');
    await screen.findByText(/20 novembre 2026/);
    expect(at()).toBe('/pending-deletion');
  });

  it('a missing server with nothing saved offers to retry, and never the sign-in', async () => {
    showAs({ status: 'unreachable', me: null }, '/');
    await h1(/connexion/i);
    expect(screen.queryByRole('link', { name: 'Se connecter' })).toBeNull();
  });

  it('an unknown address and a budget of someone else show the same screen', async () => {
    fakeApi({ 'GET /v1/me/budgets': mine(), [`GET /v1/budgets/${BUDGET_ID}`]: refused(404, 'BUDGET_NOT_FOUND'), 'GET /v1/me': { body: me } });
    const first = showAs({}, '/nothing-here');
    await screen.findByRole('heading', { level: 1 });
    const unknown = screen.getByRole('main').textContent;
    first.router.dispose();
    cleanup();
    showAs({}, `/budgets/${BUDGET_ID}`);
    await screen.findByRole('heading', { level: 1 });
    expect(screen.getByRole('main').textContent).toBe(unknown);
  });
});

describe('sign-in', () => {
  it('opens the page asked for before, once', async () => {
    fakeApi({ 'POST /v1/auth/web/refresh': refused(401, 'UNAUTHENTICATED'), 'POST /v1/auth/login': { body: signedInAs() }, 'GET /v1/me/budgets': mine() });
    const { at } = showApp('/settings');
    await h1('Two Cents');
    await userEvent.click(screen.getByRole('link', { name: 'Se connecter' }));
    await h1('Se connecter');
    expect(await violations()).toEqual([]);
    await type('E-mail', me.email);
    await type('Mot de passe', 'correct horse battery{Enter}');
    await h1('Maëlle');
    expect(at()).toBe('/settings');
    expect(await appState.getMe()).toEqual(me);
  });

  it('never says which field was wrong', async () => {
    fakeApi({ 'POST /v1/auth/web/refresh': refused(401, 'UNAUTHENTICATED'), 'POST /v1/auth/login': refused(401, 'INVALID_CREDENTIALS') });
    showApp('/login');
    await h1('Se connecter');
    await type('E-mail', me.email);
    await type('Mot de passe', 'wrong{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent(/e-mail ou mot de passe/i);
  });

  it('says why the session ended, and does not reopen the page after a chosen sign-out', async () => {
    showAs({ ...signedOut, endReason: 'logout' }, '/settings');
    await h1('Two Cents');
    expect(requestedAddress.peek()).toBeNull();
  });

  it('a new account is asked for an invitation code, then creates or joins', async () => {
    fakeApi({ 'POST /v1/auth/web/refresh': refused(401, 'UNAUTHENTICATED'), 'POST /v1/auth/signup': { body: signedInAs() }, 'GET /v1/me/budgets': mine() });
    const { at } = showApp('/sign-up');
    await screen.findByLabelText('Prénom');
    await type('E-mail', me.email);
    await type('Prénom', 'Maëlle');
    await type('Mot de passe', 'correct horse battery');
    await press('Créer un compte');
    await waitFor(() => expect(at()).toBe('/onboarding/join-code?afterSignUp=1'));
    await userEvent.click(await screen.findByRole('link', { name: 'Passer' }));
    await waitFor(() => expect(at()).toBe('/onboarding/choose'));
  });

  it('only keeps addresses of this site', () => {
    for (const bad of ['//evil.example', '/\\evil.example', 'https://evil.example', '/']) {
      requestedAddress.keep(bad);
      expect(requestedAddress.peek()).toBeNull();
    }
  });
});

describe('email links', () => {
  it('confirms once, and the token leaves the address', async () => {
    const { calls } = fakeApi({ 'POST /v1/auth/email/confirm': { body: { me } } });
    const { at } = showAs({}, '/l/confirm?t=secret');
    await screen.findByRole('link', { name: 'Continuer' });
    expect(at()).toBe('/l/confirm');
    expect(calls.filter((c) => c.route.startsWith('POST'))).toEqual([{ route: 'POST /v1/auth/email/confirm', body: { token: 'secret' } }]);
  });

  it('a used reset link offers a new one', async () => {
    fakeApi({ 'POST /v1/auth/password/reset': refused(400, 'TOKEN_INVALID') });
    const { at } = showAs(signedOut, '/l/reset?t=old');
    await screen.findByLabelText(/Nouveau mot de passe/);
    await type(/Nouveau mot de passe/, 'correct horse battery{Enter}');
    await screen.findByRole('button', { name: 'Demander un nouveau lien' });
    await press('Demander un nouveau lien');
    await waitFor(() => expect(at()).toBe('/forgot-password'));
  });
});

describe('keeping an account from its email', () => {
  const pending = { ...me, status: 'pending_deletion' as const, deletionScheduledAt: '2026-11-20T10:00:00.000Z' };
  const KEEP = 'POST /v1/me/deletion/cancel-by-link';

  it('signed out, leads to the sign-in; the token leaves the address', async () => {
    const { calls } = fakeApi({ [KEEP]: { status: 204 } });
    const { at } = showAs(signedOut, '/l/cancel-deletion?t=secret');
    await h1('Suppression annulée');
    expect(at()).toBe('/l/cancel-deletion');
    expect(calls).toEqual([{ route: KEEP, body: { token: 'secret' } }]);
    expect(screen.getByRole('link', { name: 'Se connecter' })).toHaveAttribute('href', '/login');
  });

  it('signed in to that account, the app learns it is kept', async () => {
    fakeApi({ [KEEP]: { status: 204 }, 'GET /v1/me': { body: me } });
    const { auth } = showAs({ status: 'pendingDeletion', me: pending }, '/l/cancel-deletion?t=secret');
    await h1('Suppression annulée');
    expect(auth.setMe).toHaveBeenCalledWith(me);
  });

  it('a used link says so; without network it can be tried again', async () => {
    const api: Parameters<typeof fakeApi>[0] = {};
    fakeApi(api);
    showAs(signedOut, '/l/cancel-deletion?t=secret');
    await screen.findByRole('button', { name: 'Réessayer' });
    api[KEEP] = refused(410, 'TOKEN_INVALID');
    await press('Réessayer');
    await h1("Ce lien n'est plus valide");
  });
});

describe('addresses', () => {
  const sources = Object.entries(import.meta.glob('./**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>).filter(([file]) => !/test/.test(file));

  /** Ids, month dates, view and filter names only (contracts/browser.md "Addresses"). */
  it('carry only known parameters, so no amount, label, name or search text', () => {
    const allowed = ['add', 'afterSignUp', 'current', 'figure', 'from', 'fromMonth', 'goalId', 'group', 'lineId', 'month', 'monthStart', 'owner', 'period', 'ruleId', 'source', 't'];
    // Parameters of API calls, which never reach the address bar.
    const pages = sources.filter(([file]) => !/(api|sw)\.ts$/.test(file));
    const used = new Set(pages.flatMap(([, code]) => [...code.matchAll(/[?&]([a-zA-Z]+)=/g)].map((m) => m[1]!)));
    expect([...used].filter((name) => !allowed.includes(name))).toEqual([]);
    expect(used.size).toBeGreaterThan(5);
  });

  it('a page of a budget the member is not in looks unknown too', async () => {
    fakeApi({ [`GET /v1/budgets/${BUDGET_ID}`]: refused(404, 'BUDGET_NOT_FOUND'), 'GET /v1/me': { body: me }, 'GET /v1/me/budgets': mine() });
    showAs({}, `/budgets/${BUDGET_ID}/months/2026-11-01/income`);
    await h1('Page introuvable');
  });
});

describe('invitation', () => {
  const invitation = { body: { inviterName: 'Fabien', budgetName: 'Maison', role: 'member', memberCount: 2, expiresAt: '2030-01-01T00:00:00.000Z' } };

  it('opened without an account, it comes back after signing in', async () => {
    fakeApi({
      'POST /v1/auth/web/refresh': refused(401, 'UNAUTHENTICATED'),
      'POST /v1/auth/login': { body: signedInAs() },
      'GET /v1/me/budgets': mine(),
      'GET /v1/invitations/ABC123': invitation,
    });
    const { at } = showApp('/i/abc-123');
    await h1('Two Cents');
    await userEvent.click(screen.getByRole('link', { name: 'Se connecter' }));
    await screen.findByLabelText('E-mail');
    await type('E-mail', me.email);
    await type('Mot de passe', 'correct horse battery{Enter}');
    await screen.findByText(/Maison/);
    expect(at()).toBe('/i/ABC123');
  });
});

describe('home', () => {
  it('opens the last budget used', async () => {
    fakeApi({ 'GET /v1/me/budgets': mine([summary]), [`GET /v1/budgets/${BUDGET_ID}`]: { body: budgetDetail('member') } });
    const { at } = showAs({}, '/');
    await waitFor(() => expect(at()).toBe(`/budgets/${BUDGET_ID}`));
  });

  it('a saved empty list may be out of date: the server decides', async () => {
    fakeApi({ 'GET /v1/me/budgets': mine([summary]), [`GET /v1/budgets/${BUDGET_ID}`]: { body: budgetDetail('member') } });
    const { at, router } = showAs({}, '/settings');
    await h1('Maëlle');
    queryClient.setQueryData(budgetKeys.mine, { budgets: [], recentlyDeleted: [] });
    void router.navigate('/');
    await waitFor(() => expect(at()).toBe(`/budgets/${BUDGET_ID}`));
  });

  it('a saved empty list without network offers to retry, not to create a budget', async () => {
    fakeApi({});
    const { at, router } = showAs({}, '/settings');
    await h1('Maëlle');
    queryClient.setQueryData(budgetKeys.mine, { budgets: [], recentlyDeleted: [] });
    void router.navigate('/');
    await screen.findByRole('button', { name: 'Réessayer' }, { timeout: 4000 });
    expect(at()).toBe('/');
  });

  it('without network and nothing saved, never offers to create a budget', async () => {
    fakeApi({});
    const { at } = showAs({}, '/');
    await screen.findByRole('button', { name: 'Réessayer' }, { timeout: 4000 });
    expect(at()).toBe('/');
  });
});

describe('sign-out', () => {
  it('leaves nothing in the browser', async () => {
    await appState.setMe(me);
    await (await storage()).queries.put({ key: '["budgets","mine"]', budgetId: null, data: { budgets: [summary], recentlyDeleted: [] }, updatedAt: Date.now() });
    fakeApi({
      'POST /v1/auth/web/refresh': { body: { tokens: signedInAs().tokens } },
      'GET /v1/me': { body: me },
      'POST /v1/auth/web/logout': { status: 204 },
    });
    const { at } = showApp('/settings');
    await h1('Maëlle');
    await press('Se déconnecter');
    await waitFor(() => expect(at()).toBe('/welcome'));
    const db = await storage();
    expect([await db.app.get('me'), await db.queries.all()]).toEqual([undefined, []]);
  });
});
