import { onlineManager } from '@tanstack/react-query';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { FullTransactionView, TransactionPatch } from '@two-cents/shared/contracts';

import { budgetKeys } from '@/features/budgets/query-keys';
import { BUDGET_ID, freeze, household, loaded, november, serverMonth, serverRows, START } from '@/features/dashboard/test-utils';
import { planningKeys } from '@/features/planning/query-keys';
import { queryClient } from '@/query-client';
import { storage } from '@/storage/db';
import { outbox } from '@/storage/outbox';

import { type Api, fakeApi, refused, showAs } from '../../../test/app';
import { violations } from '../../../test/axe';
import { me } from '../../../test/fixtures';

import { localTracking } from './local-tracking';
import { trackingKeys } from './query-keys';
import { startSync } from './sync';

const ROOT = `/v1/budgets/${BUDGET_ID}`;
const LIST = `/budgets/${BUDGET_ID}/months/${START}/transactions`;
const DETAIL = (id: string) => `/budgets/${BUDGET_ID}/transactions/${id}?monthStart=${START}`;
/** Answers are checked against the contract, which wants real ids. */
let LECLERC = '';
let leclerc: FullTransactionView;
let number = 10;
beforeEach(() => {
  LECLERC = `00000000-0000-7000-8000-0000000000${number++}`;
  leclerc = { ...(serverRows(november()).find((r) => r.id === 'Leclerc') as FullTransactionView), id: LECLERC };
});
const answered = (over: Partial<FullTransactionView>) => ({ body: { ...leclerc, parts: [], ...over } });
let stop = () => {};

async function open(address: string, api: Api = {}, edit: (rows: ReturnType<typeof serverRows>) => void = () => {}) {
  const network = fakeApi(api);
  outbox.setUser(me.id);
  await outbox.refresh();
  stop = startSync();
  const app = showAs({}, address);
  const rows = serverRows(november()).map((r) => (r.id === 'Leclerc' ? { ...r, id: LECLERC } : r));
  edit(rows);
  act(() => {
    [[budgetKeys.detail(BUDGET_ID), household()] as const, ...loaded(november())].forEach(([key, data]) => queryClient.setQueryData(key, data));
    queryClient.setQueryData(trackingKeys.transactions(BUDGET_ID, START), { monthStart: START, revision: '1', transactions: rows });
    queryClient.setQueryData(trackingKeys.tracking(BUDGET_ID, START), localTracking(serverMonth(november()), rows, undefined));
  });
  return { ...network, ...app, user: userEvent.setup() };
}
beforeEach(() => freeze('2026-11-12T10:00:00Z'));
afterEach(async () => {
  stop();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  await act(async () => {
    onlineManager.setOnline(true);
    await (await storage()).outbox.clear();
    await outbox.refresh();
  });
});
const link = (name: RegExp) => screen.findByRole('link', { name });
const dialog = (name: string) => screen.findByRole('dialog', { name });

describe('list of transactions (T065)', () => {
  it('by day with their total; private ones are not detailed nor openable', async () => {
    await open(LIST);
    await link(/^Leclerc/);
    expect(screen.getByText(/Total : 1\s?620,00/)).toBeInTheDocument();
    expect(screen.getByText('Privé · Fabien')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Privé/ })).toBeNull();
    expect(screen.queryByText(/Bijoutier/)).toBeNull();
    expect(screen.getByRole('heading', { name: 'mardi 3 novembre' })).toBeInTheDocument();
    expect(await violations()).toEqual([]);
  });

  it('search and filters narrow the list and its total, never the address; the detail keeps them', async () => {
    const { user, at } = await open(LIST);
    await user.type(await screen.findByLabelText('Rechercher un libellé'), 'rest');
    await waitFor(() => expect(screen.queryByRole('link', { name: /^Leclerc/ })).toBeNull());
    expect(screen.getByText(/Total : 30,00/)).toBeInTheDocument();
    expect(at()).toBe(LIST);
    await user.click(await link(/^Restaurant/));
    await dialog('Restaurant');
    expect(at()).toBe(DETAIL('Restaurant'));
    await user.click(within(await dialog('Restaurant')).getByRole('button', { name: 'Fermer' }));
    await waitFor(() => expect(at()).toBe(LIST));
    expect(screen.getByLabelText('Rechercher un libellé')).toHaveValue('rest');
    await user.clear(screen.getByLabelText('Rechercher un libellé'));
    await user.click(screen.getByRole('button', { name: 'Filtres' }));
    await user.click(within(screen.getByRole('group', { name: 'Ligne' })).getByRole('button', { name: 'Essence' }));
    expect(screen.getByText(/Total : 170,00/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Effacer les filtres' }));
    expect(screen.getByText(/Total : 1\s?620,00/)).toBeInTheDocument();
  });
});

describe('one transaction', () => {
  it('sends only what changed, on top of the version that was opened', async () => {
    const sent: TransactionPatch[] = [];
    const { user, at } = await open(DETAIL(LECLERC), {
      [`PATCH ${ROOT}/transactions/${LECLERC}`]: (body) => (sent.push(body as TransactionPatch), answered({ label: 'Marché', version: 2 })),
    });
    const panel = within(await dialog('Leclerc'));
    await user.clear(panel.getByLabelText('Libellé'));
    await user.type(panel.getByLabelText('Libellé'), 'Marché');
    await user.click(panel.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(at()).toBe(LIST));
    expect(sent).toEqual([{ expectedVersion: 1, label: 'Marché' }]);
  });

  it('split on several lines: the difference is said and blocks saving', async () => {
    const sent: TransactionPatch[] = [];
    const { user } = await open(DETAIL(LECLERC), {
      [`PATCH ${ROOT}/transactions/${LECLERC}`]: (body) => (sent.push(body as TransactionPatch), answered({ version: 2 })),
    });
    const panel = within(await dialog('Leclerc'));
    await user.click(panel.getByRole('button', { name: 'Ajouter une ligne' }));
    await user.clear(panel.getByLabelText('Montant 1'));
    await user.type(panel.getByLabelText('Montant 1'), '400');
    expect(panel.getByText(/Écart : 20,00/)).toBeInTheDocument();
    expect(panel.getByRole('button', { name: 'Enregistrer' })).toBeDisabled();
    await user.type(panel.getByLabelText('Montant 2'), '20');
    await user.click(within(panel.getByRole('group', { name: 'Ligne du budget 2' })).getByRole('button', { name: 'Essence' }));
    await user.click(panel.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toEqual({
      expectedVersion: 1,
      amountMinor: '42000',
      parts: [
        { lineId: 'Courses', subItemId: null, amountMinor: '40000' },
        { lineId: 'Essence', subItemId: null, amountMinor: '2000' },
      ],
    });
  });

  it('someone else changed it first: theirs and mine are shown, and mine goes on top when chosen', async () => {
    const versions: number[] = [];
    const theirs = { ...leclerc, label: 'Auchan', version: 5 };
    const { user, at } = await open(DETAIL(LECLERC), {
      [`PATCH ${ROOT}/transactions/${LECLERC}`]: (body) => {
        const { expectedVersion } = body as TransactionPatch;
        versions.push(expectedVersion);
        return expectedVersion === 5 ? answered({ version: 6 }) : refused(409, 'STALE_STATE', { current: theirs });
      },
    });
    const panel = within(await dialog('Leclerc'));
    await user.type(panel.getByLabelText('Libellé'), ' 2');
    await user.click(panel.getByRole('button', { name: 'Enregistrer' }));
    const question = await screen.findByRole('alertdialog');
    expect(question).toHaveTextContent('Auchan');
    expect(question).toHaveTextContent('Leclerc 2');
    await user.click(within(question).getAllByRole('button')[0]!);
    await waitFor(() => expect(at()).toBe(LIST));
    expect(versions).toEqual([1, 5]);
    expect(outbox.get()).toEqual([]);
  });

  it('a refused edit keeps what was typed, and leaves nothing to settle', async () => {
    const { user } = await open(DETAIL(LECLERC), { [`PATCH ${ROOT}/transactions/${LECLERC}`]: refused(409, 'MONTH_CLOSED') });
    const panel = within(await dialog('Leclerc'));
    await user.type(panel.getByLabelText('Libellé'), ' 2');
    await user.click(panel.getByRole('button', { name: 'Enregistrer' }));
    expect(await panel.findByText(/Ce mois est clôturé/)).toBeInTheDocument();
    expect(panel.getByLabelText('Libellé')).toHaveValue('Leclerc 2');
    expect(outbox.get()).toEqual([]);
  });

  it('two edits made offline follow each other without a false conflict', async () => {
    const other = '00000000-0000-7000-8000-0000000000c2';
    const versions: number[] = [];
    await open(LIST, {
      [`PATCH ${ROOT}/transactions/${other}`]: (body) => {
        const { expectedVersion } = body as TransactionPatch;
        versions.push(expectedVersion);
        return expectedVersion === versions.length ? answered({ id: other, version: expectedVersion + 1 }) : refused(409, 'STALE_STATE', { current: leclerc });
      },
    });
    act(() => onlineManager.setOnline(false));
    const edit = (label: string) => ({ kind: 'patch' as const, budgetId: BUDGET_ID, scope: other, payload: { budgetId: BUDGET_ID, monthStart: START, txnId: other, body: { expectedVersion: 1, label } } });
    await act(async () => void (await outbox.add(edit('A')), await outbox.add(edit('B'))));
    act(() => onlineManager.setOnline(true));
    await waitFor(() => expect(outbox.get()).toEqual([]));
    expect(versions).toEqual([1, 2]);
  });

  it('deleted at once on screen, sent only after 10 s; undone, it comes back', async () => {
    const { user, calls } = await open(DETAIL(LECLERC), { [`DELETE ${ROOT}/transactions/${LECLERC}?expectedVersion=1`]: { status: 204 } });
    const erase = async () => {
      await user.click(within(await dialog('Leclerc')).getByRole('button', { name: 'Supprimer' }));
      await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Supprimer' }));
      expect(await screen.findByText('Dépense supprimée')).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: /^Leclerc/ })).toBeNull();
    };
    await erase();
    await user.click(await screen.findByRole('button', { name: 'Annuler' }));
    await user.click(await link(/^Leclerc/));
    await erase();
    const deletions = () => calls.filter((c) => c.route.startsWith('DELETE'));
    expect(deletions()).toEqual([]);
    vi.setSystemTime(new Date('2026-11-12T10:00:11Z'));
    await act(() => outbox.refresh());
    act(() => {
      onlineManager.setOnline(false);
      onlineManager.setOnline(true);
    });
    await waitFor(() => expect(deletions()).toHaveLength(1));
  });

  it("on someone else's line: named, among the last ones, and named again before deleting (spec 008 US3)", async () => {
    const { user } = await open(DETAIL(LECLERC), {}, (rows) => {
      (rows.find((r) => r.id === LECLERC) as FullTransactionView).parts[0]!.lineId = 'Escalade';
    });
    const panel = within(await dialog('Leclerc'));
    const chips = within(panel.getByRole('group', { name: /^Ligne du budget/ })).getAllByRole('button').map((b) => b.textContent);
    expect(chips.filter((c) => c!.includes(' · '))).toEqual(['Escalade · Fabien']);
    expect(chips.indexOf('Escalade · Fabien')).toBeGreaterThan(chips.indexOf('Livret'));
    await user.click(panel.getByRole('button', { name: /^Supprimer/ }));
    expect(within(await screen.findByRole('alertdialog')).getByText('Personne concernée : Fabien')).toBeInTheDocument();
  });

  it('who may not edit reads it only; an unknown one says so', async () => {
    const { router } = await open(DETAIL(LECLERC), {}, (rows) => {
      (rows.find((r) => r.id === LECLERC) as FullTransactionView).can = { edit: false, delete: false };
    });
    const panel = within(await dialog('Leclerc'));
    expect(panel.getByText('Vous ne pouvez pas modifier cette dépense.')).toBeInTheDocument();
    expect(panel.queryByRole('button', { name: /Enregistrer|Supprimer|Ajouter/ })).toBeNull();
    await act(() => router.navigate(DETAIL('Bijoutier')));
    expect(within(await dialog('Dépense')).getByRole('alert')).toBeInTheDocument();
  });
});

describe('tracking (T066)', () => {
  it('opens an envelope beside it, with its transactions', async () => {
    const { user, at } = await open(`/budgets/${BUDGET_ID}/months/${START}/tracking`);
    await user.click(await link(/^Courses/));
    const panel = within(await dialog('Courses'));
    expect(at()).toBe(`/budgets/${BUDGET_ID}/months/${START}/envelope/Courses`);
    expect(panel.getByText(/Dépassement de 20,00/)).toBeInTheDocument();
    expect(panel.getByRole('link', { name: /^Leclerc/ })).toBeInTheDocument();
    expect(panel.queryByRole('link', { name: /^Total/ })).toBeNull();
    expect(await violations()).toEqual([]);
  });

  it('"Payé comme prévu" is recorded at once, also offline', async () => {
    const { user } = await open(`/budgets/${BUDGET_ID}/months/${START}/tracking`);
    await link(/^Courses/);
    act(() => onlineManager.setOnline(false));
    await user.click(await screen.findByRole('button', { name: 'Payé comme prévu, Livret' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Payé comme prévu, Livret' })).toBeNull());
    expect(outbox.get()).toMatchObject([{ kind: 'paidAsPlanned', payload: { lineId: 'Livret' } }]);
  });

  it("names the person on someone else's line (spec 008 US3)", async () => {
    await open(`/budgets/${BUDGET_ID}/months/${START}/tracking`);
    expect(await screen.findByRole('button', { name: 'Payé comme prévu, Escalade · Fabien' })).toBeInTheDocument();
  });

  it('a month that does not exist says so', async () => {
    await open(`/budgets/${BUDGET_ID}/months/2030-01-01/tracking`, { [`GET ${ROOT}/months/2030-01-01`]: refused(404, 'MONTH_NOT_FOUND') });
    await waitFor(() => expect(queryClient.getQueryState(planningKeys.month(BUDGET_ID, '2030-01-01'))?.error).toBeTruthy());
    expect(await screen.findByText(/n'a pas encore de budget/)).toBeInTheDocument();
  });
});
