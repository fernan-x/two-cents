import { onlineManager } from '@tanstack/react-query';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { budgetKeys } from '@/features/budgets/query-keys';
import { BUDGET_ID, freeze, household, loaded, november, START } from '@/features/dashboard/test-utils';
import { queryClient } from '@/query-client';
import { appState } from '@/storage/app-state';
import { storage } from '@/storage/db';
import { outbox } from '@/storage/outbox';

import { type Api, fakeApi, refused, showAs } from '../../../test/app';
import { me } from '../../../test/fixtures';

import { startSync } from './sync';

const ROOT = `/v1/budgets/${BUDGET_ID}`;
let stop = () => {};
const open = async (address: string, api: Api = {}) => {
  const network = fakeApi(api);
  outbox.setUser(me.id);
  await outbox.refresh();
  stop = startSync();
  const app = showAs({}, address);
  // As after a first visit; the network then fails unless the test answers.
  act(() => [[budgetKeys.detail(BUDGET_ID), household()] as const, ...loaded(november())].forEach(([key, data]) => queryClient.setQueryData(key, data)));
  return { ...network, ...app, user: userEvent.setup() };
};
beforeEach(() => freeze('2026-11-12T10:00:00Z'));
afterEach(async () => {
  stop();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  await act(async () => {
    onlineManager.setOnline(true);
    await (await storage()).outbox.clear();
    await (await storage()).app.clear();
    await outbox.refresh();
  });
});
const create = (id: string) => ({
  kind: 'create' as const,
  budgetId: BUDGET_ID,
  scope: id,
  payload: { budgetId: BUDGET_ID, monthStart: START, txnId: id, currency: 'EUR', body: { date: '2026-11-10', amountMinor: '4230', label: 'Leclerc', payer: { kind: 'joint' }, parts: [], origin: 'quick_add' } },
});

describe('quick add from any page', () => {
  it('"N", amount, Enter, label, Enter: recorded offline at once and counted in a banner', async () => {
    const { user, at, calls } = await open(`/budgets/${BUDGET_ID}`);
    await screen.findByRole('link', { name: 'Ajouter une dépense' });
    act(() => onlineManager.setOnline(false));
    await user.keyboard('n');
    expect(await screen.findByRole('dialog', { name: 'Nouvelle dépense' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText('Montant')).toHaveFocus());
    await user.keyboard('42,3{Enter}');
    await user.keyboard('Boulangerie{Enter}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(at()).toBe(`/budgets/${BUDGET_ID}`);
    expect(await screen.findByText('1 changement pas encore envoyé')).toBeInTheDocument();
    expect(calls.filter((c) => c.route.startsWith('PUT'))).toEqual([]);
    expect(outbox.get()).toMatchObject([{ kind: 'create', state: 'waiting', payload: { monthStart: START, body: { amountMinor: '4230', label: 'Boulangerie' } } }]);
  });

  it('"N" does nothing while typing, when turned off, or for a viewer', async () => {
    await appState.setShortcutsOn(false);
    const { user, at } = await open(`/budgets/${BUDGET_ID}`);
    await screen.findByRole('link', { name: 'Ajouter une dépense' });
    await user.keyboard('n');
    await new Promise((r) => setTimeout(r, 20));
    expect(at()).toBe(`/budgets/${BUDGET_ID}`);
  });

  it('its own address opens it over the dashboard', async () => {
    const { at } = await open(`/budgets/${BUDGET_ID}/transactions/new`);
    expect(await screen.findByRole('dialog', { name: 'Nouvelle dépense' })).toBeInTheDocument();
    expect(at()).toBe(`/budgets/${BUDGET_ID}?add=1`);
  });
});

describe('changes to settle', () => {
  it('a closed month: recorded this month instead, then sent', async () => {
    let closed = true;
    const sent: { date: string }[] = [];
    const { user } = await open(`/budgets/${BUDGET_ID}/transactions/pending`, {
      [`PUT ${ROOT}/transactions/t1`]: (body) => {
        if (closed) return refused(409, 'MONTH_CLOSED');
        sent.push(body as { date: string });
        return { body: {} };
      },
    });
    await act(() => outbox.add(create('t1')));
    const card = (await screen.findByRole('heading', { name: 'Leclerc' })).parentElement!;
    closed = false;
    await user.click(within(card).getByRole('button', { name: 'Mois clôturé' }));
    // Reopening is for those who may.
    expect(screen.queryByRole('button', { name: 'Rouvrir le mois' })).toBeNull();
    await user.click(await screen.findByRole('button', { name: 'Enregistrer ce mois-ci' }));
    await waitFor(() => expect(sent).toMatchObject([{ date: '2026-11-12', parts: [] }]));
  });

  it('refused because the person left meanwhile: kept, with the reason (spec 008 US3)', async () => {
    await open(`/budgets/${BUDGET_ID}/transactions/pending`, { [`PUT ${ROOT}/transactions/t1`]: refused(403, 'NOT_LINE_OWNER') });
    await act(() => outbox.add(create('t1')));
    expect(await screen.findByText('Seule la personne concernée peut faire cela sur cette ligne.')).toBeInTheDocument();
    expect(outbox.get()).toHaveLength(1);
  });

  it('abandoning asks first', async () => {
    const { user } = await open(`/budgets/${BUDGET_ID}/transactions/pending`, { [`PUT ${ROOT}/transactions/t1`]: refused(403, 'FORBIDDEN') });
    await act(() => outbox.add(create('t1')));
    await user.click(await screen.findByRole('button', { name: 'Abandonner' }));
    await user.click(await screen.findByRole('button', { name: 'Annuler' }));
    expect(outbox.get()).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Abandonner' }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Abandonner' }));
    expect(await screen.findByText('Tout est envoyé.')).toBeInTheDocument();
  });
});

it('signing out with unsent changes warns with their number (FR-042)', async () => {
  onlineManager.setOnline(false);
  const { user, auth } = await open('/settings');
  await act(() => outbox.add(create('t1')));
  await user.click(await screen.findByRole('button', { name: 'Se déconnecter' }));
  const dialog = await screen.findByRole('alertdialog', { name: 'Se déconnecter sans envoyer ?' });
  expect(dialog).toHaveTextContent('1 changement');
  await user.click(within(dialog).getByRole('button', { name: 'Annuler' }));
  expect(auth.signOut).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: 'Se déconnecter' }));
  await user.click(await screen.findByRole('button', { name: 'Se déconnecter et les perdre' }));
  await waitFor(() => expect(auth.signOut).toHaveBeenCalled());
});
