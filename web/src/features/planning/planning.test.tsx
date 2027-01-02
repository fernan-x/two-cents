import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type BudgetDetail, UpdateLineRequest, type LineView, type MonthDetail } from '@two-cents/shared/contracts';

import { budgetKeys } from '@/features/budgets/query-keys';
import { BUDGET_ID, budgetDetail } from '@/features/budgets/test-utils';
import { queryClient } from '@/query-client';

import { type Api, fakeApi, refused, showAs } from '../../../test/app';
import { violations } from '../../../test/axe';
import { setWidth } from '../../../test/setup';

import { readAmount } from './amount-field';
import { readFormula } from './formula-input';
import { planningKeys } from './query-keys';
import { subItemsBalance } from './sub-items-editor';
import { liveSummary } from './use-live-summary';

const START = '2026-11-01';
const id = (n: string) => `00000000-0000-7000-8000-0000000000${n}`;
const MAELLE = id('0a');
const FABIEN = id('0b');
const RENT = id('c1');
const SAVINGS = id('c3');
const MONTH = `/v1/budgets/${BUDGET_ID}/months/${START}`;
const PAGE = `/budgets/${BUDGET_ID}/months/${START}`;

describe('reading amounts (spec 003 FR-026)', () => {
  it.each([
    ['12,5', '1250', null],
    ['12.5', '1250', null],
    ['1 234,56', '123456', null],
    ['0', '0', null],
    ['  ', null, null],
    ['12,5a', null, 'invalid'],
    ['12,555', null, 'invalid'],
    ['-3', null, 'invalid'],
    ['1,2,3', null, 'invalid'],
    ['1 000 000,01', null, 'tooLarge'],
  ])('%s', (text, minor, error) => expect(readAmount(text, 'EUR')).toEqual({ minor, error }));

  it('periodic amounts are rounded once, by the shared rule (FR-023)', () => {
    expect(readFormula({ frequency: 'per_year', base: '80', factor: '2' }, 'EUR')).toEqual({ totalMinor: '667', formula: { kind: 'per_year', baseMinor: '8000', factor: 1 } });
    expect(readFormula({ frequency: 'times', base: '3,20', factor: '20' }, 'EUR')?.totalMinor).toBe('6400');
    expect(readFormula({ frequency: 'times', base: '3,20', factor: '' }, 'EUR')).toBeNull();
  });

  it('sub-items may leave a rest or exceed the total (FR-015)', () => {
    const item = (amount: string) => ({ key: amount, label: 'x', amount });
    expect(subItemsBalance([item('10'), item('')], '1500', 'EUR')).toBe(500n);
    expect(subItemsBalance([item('20')], '1500', 'EUR')).toBe(-500n);
    expect(subItemsBalance([item('a')], '1500', 'EUR')).toBeNull();
  });
});

const line = (over: Partial<LineView>): LineView =>
  ({
    id: RENT,
    seriesId: RENT,
    group: 'recurring_shared',
    kind: 'expense',
    label: 'Loyer',
    categoryId: null,
    isEnvelope: false,
    subItems: [],
    ownerMembershipId: null,
    isPrivate: false,
    splitMode: 'custom',
    payerMembershipId: null,
    totalMinor: '190000',
    shares: [
      { membershipId: MAELLE, amountMinor: '95000' },
      { membershipId: FABIEN, amountMinor: '95000' },
    ],
    formula: null,
    position: 0,
    version: 1,
    isException: false,
    usualTotalMinor: null,
    needsReview: false,
    needsIncome: false,
    editable: true,
    ...over,
  }) as LineView;

function monthOf(over: Partial<MonthDetail> = {}, canEdit = true): MonthDetail {
  const base = {
    month: { start: START, end: '2026-11-30', status: 'draft', revision: '1', createdFrom: 'scratch', activatedAt: null, closedAt: null },
    currency: 'EUR',
    members: [
      { membershipId: MAELLE, displayName: 'Maëlle', formerMember: false, isMe: canEdit, order: 0 },
      { membershipId: FABIEN, displayName: 'Fabien', formerMember: false, isMe: false, order: 1 },
    ],
    incomes: [
      { id: id('e1'), membershipId: MAELLE, label: 'Salaire', amountMinor: '90000', countsTowardHousehold: true, isMealVoucher: false, toConfirm: false, isPrimary: true, position: 0, version: 1, editable: canEdit },
      { id: id('e2'), membershipId: FABIEN, label: null, amountMinor: '200000', countsTowardHousehold: true, isMealVoucher: false, toConfirm: false, isPrimary: true, position: 0, version: 1, editable: false },
    ],
    lines: [
      line({ editable: canEdit }),
      line({ id: id('c2'), seriesId: id('c2'), group: 'personal', label: 'Escalade', ownerMembershipId: FABIEN, splitMode: null, totalMinor: '5500', shares: [{ membershipId: FABIEN, amountMinor: '5500' }], editable: false }),
      line({ id: SAVINGS, seriesId: SAVINGS, label: 'Livret', kind: 'savings', position: 1, totalMinor: '2000', shares: [{ membershipId: FABIEN, amountMinor: '2000' }], editable: canEdit }),
    ],
    privateAggregates: [{ membershipId: FABIEN, totalMinor: '10000', savingsMinor: '0', count: 2 }],
    actuals: null,
    flags: { incomesToConfirm: [], linesNeedReview: [], linesNeedIncome: [] },
    can: { editShared: canEdit, changeStatus: canEdit ? ['activate'] : [] },
    ...over,
  } as unknown as MonthDetail;
  return { ...base, summary: liveSummary(base) };
}

function open(address: string, api: Api = {}, { month = monthOf(), budget = budgetDetail('member', { myIncomeMissing: false }) }: { month?: MonthDetail; budget?: BudgetDetail } = {}) {
  const network = fakeApi({ [`GET /v1/budgets/${BUDGET_ID}/categories`]: { body: { categories: [] } }, ...api });
  const app = showAs({}, address);
  act(() => {
    queryClient.setQueryData(budgetKeys.detail(BUDGET_ID), budget);
    queryClient.setQueryData(planningKeys.month(BUDGET_ID, START), month);
  });
  return { ...network, ...app, user: userEvent.setup() };
}
afterEach(() => vi.unstubAllGlobals());
const plain = (s: string | null) => (s ?? '').replace(/\s/g, ' ');

describe('the plan on a phone', () => {
  it('says the overrun in words, and offers only what the member may change (FR-018, FR-032)', async () => {
    open(PAGE);
    // Maëlle: 900 € income, 950 € rent → −50 €.
    const maelle = await screen.findByRole('group', { name: 'Maëlle' });
    expect(maelle).toHaveTextContent('Dépassement');
    expect(plain(maelle.textContent)).toContain('-50,00 €');
    expect(screen.getByRole('group', { name: 'Fabien' })).not.toHaveTextContent('Dépassement');
    // Every DI (spec 008), DCR and DCE.
    expect(screen.getAllByRole('link', { name: /^Ajouter une ligne dans/ })).toHaveLength(4);
    expect(screen.getByRole('link', { name: /^Loyer/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Escalade/ })).toBeNull();
    expect(screen.getByText('Ligne de Fabien, lecture seule')).toBeInTheDocument();
    expect(plain(screen.getByText(/^Privé, 2 lignes/).textContent)).toBe('Privé, 2 lignes, 100,00 €');
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('a viewer sees everything read-only', async () => {
    open(PAGE, {}, { month: monthOf({}, false), budget: budgetDetail('viewer') });
    expect(await screen.findAllByText('Lecture seule')).not.toHaveLength(0);
    expect(screen.getByText('Loyer')).toBeInTheDocument();
    for (const name of [/Ajouter/, /Loyer/, /Gérer/]) expect(screen.queryByRole('link', { name })).toBeNull();
    expect(screen.queryByRole('button', { name: /Organiser|Valider/ })).toBeNull();
  });

  it('a missing month offers to create it', async () => {
    fakeApi({ [`GET ${MONTH}`]: refused(404, 'MONTH_NOT_FOUND') });
    showAs({}, PAGE);
    act(() => void queryClient.setQueryData(budgetKeys.detail(BUDGET_ID), budgetDetail('member')));
    expect(await screen.findByRole('link', { name: 'Créer le budget du mois' })).toHaveAttribute('href', `/budgets/${BUDGET_ID}/months/new?period=${START}`);
  });

  it('orders lines', async () => {
    const { user, calls } = open(PAGE, { [`PUT ${MONTH}/lines/order`]: { body: monthOf() } });
    await user.click(await screen.findByRole('button', { name: 'Organiser' }));
    await user.click(screen.getByRole('button', { name: 'Monter Loyer' })); // already first
    await user.click(screen.getByRole('button', { name: 'Descendre Loyer' }));
    await waitFor(() => expect(calls.filter((c) => c.route.startsWith('PUT'))).toEqual([{ route: `PUT ${MONTH}/lines/order`, body: { group: 'recurring_shared', lineIds: [SAVINGS, RENT] } }]));
  });

  it('validating asks first, then marks the lines to check', async () => {
    const { user, calls } = open(PAGE, { [`POST ${MONTH}/status`]: refused(409, 'LINES_NEED_REVIEW', { lineIds: [RENT] }) });
    await user.click(await screen.findByRole('button', { name: 'Valider le plan' }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Annuler' }));
    expect(calls.some((c) => c.route.startsWith('POST'))).toBe(false);
    await user.click(screen.getByRole('button', { name: 'Valider le plan' }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Confirmer' }));
    expect(await screen.findByText('1 ligne à vérifier avant de valider le plan.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Loyer/ })).toHaveTextContent('À vérifier');
  });
});

describe('the plan on a desktop', () => {
  beforeEach(() => setWidth(1280));
  it('is a table with one column per member, whose columns add up', async () => {
    open(PAGE);
    const table = await screen.findByRole('table');
    expect(within(table).getAllByRole('columnheader').map((h) => plain(h.textContent))).toEqual([
      'Reste à vivre',
      expect.stringContaining('Maëlle'),
      expect.stringContaining('Fabien'),
      expect.stringContaining('Foyer'),
    ]);
    expect(within(table).getByRole('columnheader', { name: /Maëlle/ })).toHaveTextContent('Dépassement');
    const rent = within(table).getByRole('rowheader', { name: /Loyer/ }).closest('tr')!;
    expect(within(rent).getAllByRole('cell').map((c) => plain(c.querySelector('[aria-hidden]')!.textContent))).toEqual(['950,00 €', '950,00 €', '1 900,00 €']);
    const planned = within(table).getByRole('rowheader', { name: 'Total prévu' }).closest('tr')!;
    // Fabien: 950 + 20 + 55 + 100 hidden.
    expect(within(planned).getAllByRole('cell').map((c) => plain(c.querySelector('[aria-hidden]')!.textContent))).toEqual(['950,00 €', '1 125,00 €', '2 075,00 €']);
  });

  it('follows the typing, here and in the plan (FR-031)', async () => {
    const { user } = open(`${PAGE}/line?lineId=${RENT}`);
    const panel = await screen.findByRole('dialog', { name: 'Modifier la ligne' });
    const share = within(panel).getByLabelText('Part de Maëlle (EUR)');
    await user.clear(share);
    await user.type(share, '800');
    expect(plain(within(panel).getByText(/en trop|Il manque/).textContent)).toBe('Il manque 150,00 €');
    expect(within(panel).getByRole('button', { name: 'Enregistrer' })).toBeDisabled();
    await user.clear(within(panel).getByLabelText(/^Total \(EUR/));
    expect(plain(within(panel).getByRole('group', { name: 'Reste à vivre après cette modification' }).textContent)).toContain('100,00 €');
    const column = screen.getByRole('columnheader', { name: /Maëlle/, hidden: true });
    await waitFor(() => expect(plain(column.textContent)).toContain('100,00 €'));
    expect(column).not.toHaveTextContent('Dépassement');
  });

  it.each([375, 1280])('has no accessibility violation at %s px', async (width) => {
    setWidth(width);
    open(PAGE);
    await screen.findAllByText('Loyer');
    expect(await violations()).toEqual([]);
  });
});

describe('the line form', () => {
  const edit = async (api: Api, month?: MonthDetail) => {
    const app = open(`${PAGE}/line?lineId=${RENT}`, api, { month });
    const panel = await screen.findByRole('dialog', { name: 'Modifier la ligne' });
    const typeShare = async (text: string) => {
      await app.user.clear(within(panel).getByLabelText(/^Total \(EUR/));
      const share = within(panel).getByLabelText('Part de Maëlle (EUR)');
      await app.user.clear(share);
      await app.user.type(share, text);
    };
    return { ...app, panel, typeShare, save: () => app.user.click(within(panel).getByRole('button', { name: 'Enregistrer' })) };
  };

  it('asks whether later months follow, and sends exact cents', async () => {
    const { typeShare, save, user, calls, at } = await edit({ [`PATCH ${MONTH}/lines/${RENT}`]: { body: monthOf() } });
    await typeShare('800,5');
    await save();
    await user.click(await screen.findByRole('button', { name: 'Ce mois-ci uniquement' }));
    await waitFor(() => expect(at()).toBe(PAGE));
    const sent = calls.find((c) => c.route.startsWith('PATCH'))!.body;
    expect(UpdateLineRequest.parse(sent)).toMatchObject({
      expectedVersion: 1,
      scope: 'this_month_only',
      amount: {
        entry: 'shares',
        shares: [
          { membershipId: MAELLE, amountMinor: '80050' },
          { membershipId: FABIEN, amountMinor: '95000' },
        ],
      },
    });
  });

  it('a name alone is saved without asking about amounts', async () => {
    const { panel, save, user, calls, at } = await edit({ [`PATCH ${MONTH}/lines/${RENT}`]: { body: monthOf() } });
    await user.type(within(panel).getByLabelText('Libellé'), ' et charges');
    await save();
    await waitFor(() => expect(at()).toBe(PAGE));
    const sent = calls.find((c) => c.route.startsWith('PATCH'))!.body;
    expect(sent).toMatchObject({ label: 'Loyer et charges', expectedVersion: 1 });
    expect(sent).not.toHaveProperty('amount');
  });

  it("the partner's change arriving while typing neither replaces the text nor gets lost (FR-034)", async () => {
    const theirs = line({ version: 2, label: 'Loyer', totalMinor: '200000' });
    const { panel, save, typeShare, user, calls } = await edit({
      [`PATCH ${MONTH}/lines/${RENT}`]: (body) => ((body as { expectedVersion: number }).expectedVersion === 1 ? refused(409, 'STALE_STATE', { current: theirs }) : { body: monthOf() }),
    });
    await typeShare('800');
    // The month is refreshed behind the form, already at version 2.
    act(() => void queryClient.setQueryData(planningKeys.month(BUDGET_ID, START), monthOf({ lines: [theirs] })));
    expect(within(panel).getByLabelText('Part de Maëlle (EUR)')).toHaveValue('800');
    await save();
    await user.click(await screen.findByRole('button', { name: 'À partir de ce mois' }));
    const conflict = await screen.findByRole('alertdialog', { name: /Modifié par quelqu'un d'autre/ });
    expect(plain(conflict.textContent)).toContain('Valeur actuelle : Loyer — 2 000,00 €. Votre valeur : Loyer — 1 750,00 €.');
    await user.click(within(conflict).getByRole('button', { name: 'Garder la mienne' }));
    await waitFor(() => expect(calls.filter((c) => c.route.startsWith('PATCH')).map((c) => (c.body as { expectedVersion: number; scope: string }))).toMatchObject([{ expectedVersion: 1 }, { expectedVersion: 2, scope: 'from_this_month_on' }]));
  });

  it('deleted by the partner while typing: the text stays', async () => {
    const { panel, typeShare } = await edit({});
    await typeShare('800');
    act(() => void queryClient.setQueryData(planningKeys.month(BUDGET_ID, START), monthOf({ lines: [] })));
    expect(within(panel).getByLabelText('Part de Maëlle (EUR)')).toHaveValue('800');
  });

  it('asks before typed changes are lost; nothing typed, nothing asked', async () => {
    const { panel, user, at, router } = await edit({});
    await user.type(within(panel).getByLabelText('Libellé'), 's');
    const before = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(before);
    expect(before.defaultPrevented).toBe(true);
    await user.click(within(panel).getByRole('button', { name: 'Fermer' }));
    await user.click(within(await screen.findByRole('alertdialog', { name: 'Quitter sans enregistrer ?' })).getByRole('button', { name: 'Continuer la saisie' }));
    expect(within(panel).getByLabelText('Libellé')).toHaveValue('Loyers');
    // At once: each attempt has its own question.
    await user.keyboard('{Escape}');
    await user.click(await screen.findByRole('button', { name: 'Quitter' }));
    await waitFor(() => expect(at()).toBe(PAGE));
    act(() => void router.navigate(`${PAGE}/line?lineId=${RENT}`));
    await user.click(within(await screen.findByRole('dialog', { name: 'Modifier la ligne' })).getByRole('button', { name: 'Fermer' }));
    await waitFor(() => expect(at()).toBe(PAGE));
  });

  it.each([
    ['Vacances', /l’objectif Vacances sortira du bocal/],
    [null, /^(?!.*bocal)/s],
  ])('deleting a savings line linked to %s says what it empties (spec 006 US5)', async (goal, expected) => {
    const view = {
      currency: 'EUR',
      goals: [{ id: 'g1', name: 'Vacances' }],
      lines: [{ seriesId: SAVINGS, label: 'Livret', goalId: goal && 'g1', editable: true }],
    };
    const { user } = open(`${PAGE}/line?lineId=${SAVINGS}`);
    queryClient.setQueryDefaults(['budgets', BUDGET_ID, 'habits'], { staleTime: Infinity });
    queryClient.setQueryData((await import('@/features/habits/query-keys')).habitsKeys.goals(BUDGET_ID), view);
    await user.click(await screen.findByRole('button', { name: 'Supprimer la ligne' }));
    expect(await screen.findByRole('alertdialog', { name: 'Supprimer « Livret » ?' })).toHaveTextContent(expected);
  });

  it("another member's line, opened by its address, is only shown", async () => {
    open(`${PAGE}/line?lineId=${id('c2')}`);
    const panel = await screen.findByRole('dialog');
    expect(panel).toHaveTextContent('Escalade');
    expect(within(panel).queryByRole('textbox')).toBeNull();
  });

  it('a new line of a group, split equally', async () => {
    const { user, calls } = open(`${PAGE}/line?group=one_off_shared`, { [`POST ${MONTH}/lines`]: { body: monthOf() } });
    const panel = await screen.findByRole('dialog', { name: 'Nouvelle ligne' });
    await waitFor(() => expect(within(panel).getByLabelText('Libellé')).toHaveFocus());
    await user.type(within(panel).getByLabelText('Libellé'), 'Ampoules');
    await user.click(within(panel).getByRole('radio', { name: 'Moitié-moitié' }));
    await user.type(within(panel).getByLabelText('Total (EUR)'), '10,01{Enter}');
    await waitFor(() =>
      expect(calls.find((c) => c.route.startsWith('POST'))?.body).toMatchObject({ group: 'one_off_shared', label: 'Ampoules', split: { mode: 'equal' }, amount: { entry: 'total', totalMinor: '1001' } }),
    );
  });
});

describe('incomes', () => {
  it('edits mine, shows the others; a change elsewhere shows at once unless typing', async () => {
    const route = `PATCH ${MONTH}/incomes/${id('e1')}`;
    const withIncome = (amountMinor: string, version: number) => monthOf({ incomes: [{ ...monthOf().incomes[0]!, amountMinor, version }, monthOf().incomes[1]!] });
    const { user, calls } = open(`${PAGE}/income`, { [route]: { body: withIncome('95050', 3) } });
    const form = await screen.findByRole('form', { name: 'Salaire' });
    const amount = within(form).getByLabelText('Montant (EUR)');
    const arrives = (m: MonthDetail) => act(() => void queryClient.setQueryData(planningKeys.month(BUDGET_ID, START), m));
    arrives(withIncome('91000', 2));
    await waitFor(() => expect(amount).toHaveValue('910,00'));
    await user.clear(amount);
    await user.type(amount, '950,5');
    arrives(withIncome('91000', 2));
    expect(amount).toHaveValue('950,5');
    await user.click(within(form).getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(amount).toHaveValue('950,50'));
    expect(calls.find((c) => c.route === route)?.body).toEqual({ expectedVersion: 2, label: 'Salaire', amountMinor: '95050', countsTowardHousehold: true, isMealVoucher: false });
    expect(within(form).getByRole('button', { name: 'Enregistrer' })).toBeDisabled();
    expect(plain(screen.getByRole('heading', { name: 'Revenus de Fabien' }).closest('section')!.textContent)).toContain('2 000,00 €');
    expect(await violations()).toEqual([]);
  });
});

describe('months', () => {
  const LIST = `GET /v1/budgets/${BUDGET_ID}/months`;
  const item = { start: START, end: '2026-11-30', status: 'active', members: [{ membershipId: FABIEN, whatsLeftMinor: '-684', overrun: true }] };
  it('lists them with the figures of each member', async () => {
    open(`/budgets/${BUDGET_ID}/months`, { [LIST]: { body: { months: [item], nextCursor: null } } });
    const card = await screen.findByRole('group', { name: 'Novembre 2026' });
    expect(plain(card.textContent)).toContain('-6,84 €');
    expect(card).toHaveTextContent('Dépassement');
    expect(within(card).getByRole('link', { name: /Utiliser comme base/ })).toHaveAttribute('href', `/budgets/${BUDGET_ID}/months/new?from=${START}`);
  });

  it('creates one over the list, from the month chosen as a base', async () => {
    const { user, calls, at } = open(`/budgets/${BUDGET_ID}/months/new?from=${START}&period=2026-12-01`, {
      [LIST]: { body: { months: [], nextCursor: null } },
      [`GET /v1/budgets/${BUDGET_ID}/templates`]: { body: { templates: [] } },
      [`POST /v1/budgets/${BUDGET_ID}/months`]: { status: 201, body: monthOf() },
    });
    const panel = await screen.findByRole('dialog', { name: 'Nouveau mois' });
    expect(within(panel).getByRole('radio', { name: 'Décembre 2026' })).toBeChecked();
    expect(within(panel).getByRole('radio', { name: /^Depuis un modèle/ })).toBeDisabled();
    await user.click(within(panel).getByRole('switch', { name: 'Inclure les dépenses exceptionnelles' }));
    await user.click(within(panel).getByRole('button', { name: 'Créer le mois' }));
    await waitFor(() => expect(at()).toBe(`/budgets/${BUDGET_ID}/months/2026-12-01`));
    expect(calls.find((c) => c.route.startsWith('POST'))?.body).toEqual({ periodStart: '2026-12-01', source: { kind: 'month', monthStart: START, includeOneOff: true } });
  });
});

/** As the server answers an editor since spec 008: everything visible is editable. */
function openToAll(over: Partial<MonthDetail> = {}): MonthDetail {
  const base = monthOf();
  return monthOf({ incomes: base.incomes.map((i) => ({ ...i, editable: true })), lines: base.lines.map((l) => ({ ...l, editable: true })), ...over });
}

describe("everyone's incomes (spec 008 US1)", () => {
  const section = (name: string) => within(screen.getByRole('region', { name }));
  const incomes = `${MONTH}/incomes`;

  it('has a section per person, mine first; adding sends whose it is', async () => {
    const month = openToAll();
    const { user, calls } = open(`${PAGE}/income`, { [`POST ${incomes}`]: { status: 201, body: month } }, { month });
    expect((await screen.findAllByRole('heading', { level: 2 })).map((h) => h.textContent)).toEqual(['Mes revenus', 'Revenus de Fabien']);
    const form = within(section('Revenus de Fabien').getByRole('form', { name: 'Ajouter un revenu · Fabien' }));
    expect(form.getByText('Pour Fabien')).toBeInTheDocument();
    await user.type(form.getByLabelText(/^Montant/), '160');
    await user.click(form.getByRole('button', { name: 'Ajouter un revenu' }));
    await waitFor(() => expect(calls.find((c) => c.route === `POST ${incomes}`)?.body).toMatchObject({ membershipId: FABIEN, amountMinor: '16000' }));
    expect(section('Mes revenus').queryByText('Pour Maëlle')).toBeNull();
  });

  it("asks before deleting someone else's, with their name; not for mine", async () => {
    const month = openToAll();
    const theirs = `DELETE ${incomes}/${id('e2')}?expectedVersion=1`;
    const mine = `DELETE ${incomes}/${id('e1')}?expectedVersion=1`;
    const { user, calls } = open(`${PAGE}/income`, { [theirs]: { body: month }, [mine]: { body: month } }, { month });
    await screen.findByRole('region', { name: 'Revenus de Fabien' });
    await user.click(section('Revenus de Fabien').getByRole('button', { name: 'Supprimer ce revenu' }));
    const dialog = within(await screen.findByRole('alertdialog'));
    expect(dialog.getByText('Personne concernée : Fabien')).toBeInTheDocument();
    expect(calls.some((c) => c.route === theirs)).toBe(false);
    await user.click(dialog.getByRole('button', { name: 'Supprimer ce revenu' }));
    await waitFor(() => expect(calls.some((c) => c.route === theirs)).toBe(true));
    await user.click(section('Mes revenus').getByRole('button', { name: 'Supprimer ce revenu' }));
    await waitFor(() => expect(calls.some((c) => c.route === mine)).toBe(true));
  });

  it.each(['', '/income'])('confirms one person at a time, by name (%s)', async (page) => {
    const base = openToAll();
    const month = openToAll({ incomes: base.incomes.map((i) => ({ ...i, toConfirm: true })), flags: { ...base.flags, incomesToConfirm: [MAELLE, FABIEN] } });
    const route = `POST ${incomes}/confirm`;
    const { user, calls } = open(`${PAGE}${page}`, { [route]: { body: base } }, { month });
    expect(await screen.findByRole('button', { name: 'Confirmer mes revenus' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Confirmer les revenus pour Fabien' }));
    await waitFor(() => expect(calls.find((c) => c.route === route)?.body).toEqual({ membershipId: FABIEN }));
  });

  it('only shows them to a viewer, or for someone who left', async () => {
    open(`${PAGE}/income`, {}, { month: monthOf({}, false), budget: budgetDetail('viewer') });
    await screen.findByRole('region', { name: 'Revenus de Fabien' });
    expect(screen.queryByRole('form')).toBeNull();
    expect(screen.queryByRole('button', { name: /revenu/ })).toBeNull();
  });
});

describe("everyone's personal lines (spec 008 US2)", () => {
  const GYM = id('c2');

  it.each([375, 1280])('"add" in a section opens the form for that person (%s px)', async (width) => {
    setWidth(width);
    const month = openToAll();
    const route = `POST ${MONTH}/lines`;
    const { user, calls, at } = open(PAGE, { [route]: { status: 201, body: month } }, { month });
    await user.click(await screen.findByRole('link', { name: /DI de Fabien/ }));
    expect(at()).toBe(`${PAGE}/line?group=personal&owner=${FABIEN}`);
    expect(await screen.findByRole('radio', { name: 'Fabien' })).toBeChecked();
    expect(screen.queryByRole('switch', { name: /^Ligne privée/ })).toBeNull();
    await user.type(screen.getByLabelText('Libellé'), 'Forfait');
    await user.type(screen.getByLabelText(/^Total/), '15');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(calls.find((c) => c.route === route)?.body).toMatchObject({ group: 'personal', ownerMembershipId: FABIEN, label: 'Forfait' }));
    expect(calls.find((c) => c.route === route)?.body).not.toHaveProperty('isPrivate');
  });

  it('is me by default, with the private switch; choosing someone else removes it', async () => {
    const { user } = open(`${PAGE}/line?group=personal`, {}, { month: openToAll() });
    expect(await screen.findByRole('radio', { name: 'Maëlle' })).toBeChecked();
    expect(screen.getByRole('switch', { name: /^Ligne privée/ })).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Fabien' }));
    expect(screen.queryByRole('switch', { name: /^Ligne privée/ })).toBeNull();
  });

  it("changes someone else's line without choosing whose it is, and names them", async () => {
    const month = openToAll();
    const route = `PATCH ${MONTH}/lines/${GYM}`;
    const { user, calls } = open(`${PAGE}/line?lineId=${GYM}`, { [route]: { body: month } }, { month });
    expect(await screen.findByText('Pour Fabien')).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: 'Fabien' })).toBeNull();
    expect(screen.queryByRole('switch', { name: /^Ligne privée/ })).toBeNull();
    await user.type(screen.getByLabelText('Libellé'), ' 2');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(calls.find((c) => c.route === route)?.body).toMatchObject({ label: 'Escalade 2' }));
    const body = calls.find((c) => c.route === route)?.body;
    expect(body).not.toHaveProperty('isPrivate');
    expect(body).not.toHaveProperty('ownerMembershipId');
  });

  it('names them before deleting', async () => {
    const { user } = open(`${PAGE}/line?lineId=${GYM}`, {}, { month: openToAll() });
    await user.click(await screen.findByRole('button', { name: 'Supprimer la ligne' }));
    expect(within(await screen.findByRole('alertdialog')).getByText(/Personne concernée : Fabien/)).toBeInTheDocument();
  });

  it('closes with a reason when the line has become private meanwhile', async () => {
    const month = openToAll();
    const hidden = openToAll({ lines: month.lines.filter((l) => l.id !== GYM) });
    const { user, at } = open(`${PAGE}/line?lineId=${GYM}`, { [`PATCH ${MONTH}/lines/${GYM}`]: refused(404, 'NOT_FOUND'), [`GET ${MONTH}`]: { body: hidden } }, { month });
    await user.type(await screen.findByLabelText('Libellé'), ' 2');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(await screen.findByText('Cette ligne a été supprimée ou rendue privée. Rien n’a été enregistré.')).toBeInTheDocument();
    await waitFor(() => expect(at()).toBe(PAGE));
    await waitFor(() => expect(screen.queryByText('Escalade')).toBeNull());
  });
});
