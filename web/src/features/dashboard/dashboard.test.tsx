import { onlineManager } from '@tanstack/react-query';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { NoPlan, TrendsView } from '@two-cents/shared/contracts';
import type { RouteObject } from 'react-router';
import { Outlet } from 'react-router';
import type { Mock } from 'vitest';

import { ApiError } from '@/auth/api-client';
import { planningApi } from '@/features/planning/api';
import { planningKeys } from '@/features/planning/query-keys';
import i18n from '@/i18n';
import BreakdownPanel from '@/routes/budgets/$budgetId/breakdown';
import BudgetHome from '@/routes/budgets/$budgetId/index';
import MenuPanel from '@/routes/budgets/$budgetId/menu';

import { violations } from '../../../test/axe';
import { dashboardApi } from './api';
import { currentMonthOf, daysText } from './month-dates';
import { dashboardKeys } from './query-keys';
import { BUDGET_ID, END, FABIEN, freeze, household, loaded, MAELLE, november, renderAt, serverDashboard, serverMonth, START } from './test-utils';

vi.mock('@/features/planning/api', () => ({ planningApi: { createMonth: vi.fn(), months: vi.fn(async () => ({ months: [], nextCursor: null })) } }));
vi.mock('@/features/budgets/api', () => ({ budgetsApi: { open: vi.fn(async () => undefined) } }));
vi.mock('./api', () => ({
  dashboardApi: { month: vi.fn(), trends: vi.fn(), markTransfer: vi.fn(), unmarkTransfer: vi.fn(), recap: vi.fn(), setRecap: vi.fn() },
}));

const ROOT = `/budgets/${BUDGET_ID}`;
const MONTH = `${ROOT}/months/${START}`;
const routes: RouteObject[] = [
  {
    path: '/budgets/:budgetId',
    Component: BudgetHome,
    children: [
      { path: 'menu', Component: MenuPanel },
      { path: 'breakdown', Component: BreakdownPanel },
    ],
  },
  { path: '*', Component: Outlet },
];
const home = (cache = loaded(november()), detail = household(), search = '') => renderAt(routes, `${ROOT}${search}`, cache, detail);
/** Role names keep the no-break spaces of amounts, unlike texts. */
const named = (name: string | RegExp) => (actual: string) => {
  const plain = actual.replace(/\s/g, ' ');
  return typeof name === 'string' ? plain === name : name.test(plain);
};
const link = (name: string | RegExp) => screen.getByRole('link', { name: named(name) });
const text = (s: string | RegExp) => screen.getByText(s);
const api = dashboardApi as unknown as Record<keyof typeof dashboardApi, Mock>;
const create = planningApi.createMonth as Mock;

beforeEach(() => {
  freeze('2026-11-12T10:00:00Z');
  for (const fn of [...Object.values(api), create]) fn.mockReset();
  api.month.mockResolvedValue({ notModified: true, etag: null });
  api.trends.mockRejectedValue(new Error('none'));
});
afterEach(() => {
  vi.useRealTimers();
  onlineManager.setOnline(true);
});

describe('Dashboard (spec 005 US1)', () => {
  it('shows saved figures at once, in the "Us" view, with everyone’s what’s left', async () => {
    await home();
    expect(screen.queryByText('Chargement…')).toBeNull();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Novembre 2026');
    text('Plan validé · 18 jours restants');
    text('Vue du foyer');
    text('1 050,00 €');
    text('1 445,00 €');
    // Household: 4 500 € of income (vouchers apart), 2 005 € planned, 1 632 € spent.
    link('Revenus : 4 500,00 euros, voir le détail');
    link('Revenus non comptés : 100,00 euros, voir le détail');
    link('Prévu : 2 005,00 euros, voir le détail');
    link(/^Dépensé : 1 632,00 euros/);
    link('Reste estimé en fin de mois : 2 445,00 euros, voir le détail');
    // Livret and Escalade.
    text('2 lignes non suivies');
  });

  it('has no accessibility violation', async () => {
    await home();
    expect(await violations()).toEqual([]);
  });

  it('switches to a member and names the view', async () => {
    await home();
    await userEvent.click(screen.getByRole('radio', { name: 'Maëlle' }));
    text('Vue de Maëlle');
    text('1 050,00 €');
    expect(screen.queryByText('1 445,00 €')).toBeNull();
    expect(screen.queryByRole('link', { name: /^Revenus :/ })).toBeNull();
    text('Enveloppes · foyer');
  });

  it('shows a negative what’s left with an icon and a word', async () => {
    await home(loaded(november({ incomes: [{ id: 'i1', label: null, membershipId: MAELLE, amount: 90000n, counts: true }] })));
    expect(screen.getAllByText('Dépassement').length).toBeGreaterThan(0);
    link(/^Reste à vivre, Maëlle : moins 50,00 euros/);
  });

  it('keeps the figures when a refresh fails, and says how old they are', async () => {
    api.month.mockRejectedValue(new ApiError('NETWORK', 0));
    const { client } = await home();
    expect(screen.queryByText(/Dernière mise à jour/)).toBeNull();
    await act(() => client.refetchQueries({ queryKey: dashboardKeys.month(BUDGET_ID, START) }));
    await screen.findByText(/Dernière mise à jour : /);
    text('1 050,00 €');
  });

  it('a first opening without connection explains itself and shows no amount', async () => {
    onlineManager.setOnline(false);
    await home([]);
    text('Rien à afficher sans connexion');
    expect(screen.queryByText(/€/)).toBeNull();
  });

  it('hides the switch when one person contributes', async () => {
    await home(loaded(november({ members: [{ membershipId: MAELLE, order: 0 }] })));
    expect(screen.queryByRole('radio', { name: 'Nous' })).toBeNull();
  });

  it('keeps the missing income reminder', async () => {
    await home(undefined, household({ myIncomeMissing: true }));
    expect(link('Indiquer mes revenus')).toHaveAttribute('href', `${ROOT}/income`);
  });

  it('says when nothing was recorded yet, and keeps the plan visible', async () => {
    await home(loaded(november({ txns: [] })));
    text(/Choisissez « \+ »/);
    link('Prévu : 2 005,00 euros, voir le détail');
  });
});

describe('Menu', () => {
  it('reaches everything else, and closing it returns to the month', async () => {
    const { router } = await home();
    await act(() => router.navigate(`${ROOT}/menu?month=${START}`, { state: { panel: true } }));
    const menu = within(screen.getByRole('dialog'));
    expect(menu.getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual([
      MONTH,
      `${MONTH}/tracking`,
      `${ROOT}/share?month=${START}`,
      `${ROOT}/goals`,
      `${ROOT}/months`,
      `${ROOT}/recurring`,
      `${ROOT}/members`,
      `${ROOT}/settings`,
      '/settings',
      `/budgets/picker?current=${BUDGET_ID}`,
    ]);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(router.state.location.pathname).toBe(ROOT));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('Alerts and envelopes (spec 005 US3)', () => {
  // Maëlle's plan is 50,00 € too high; Courses over; Livret expected on the 5th; Essence at 85 %; a balance.
  const busy = november({
    incomes: [
      { id: 'i1', label: null, membershipId: MAELLE, amount: 90000n, counts: true },
      { id: 'i2', label: null, membershipId: FABIEN, amount: 250000n, counts: true },
    ],
    expected: [{ lineId: 'Livret', expectedOn: '2026-11-05' }],
    balances: [{ from: MAELLE, to: FABIEN, amount: 2340n }],
  });

  it('shows the first three in order, then the others on demand, each opening its subject', async () => {
    await home(loaded(busy));
    expect(link(/^Maëlle : le plan dépasse les revenus de 50,00/)).toHaveAttribute('href', MONTH);
    expect(link(/^Courses : budget dépassé de 20,00/)).toHaveAttribute('href', `${MONTH}/envelope/Courses`);
    expect(link(/^Livret : attendu le 5 nov/)).toHaveAttribute('href', `${MONTH}/tracking`);
    expect(screen.queryByRole('link', { name: /^Essence : 85/ })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: '2 autres' }));
    link(/^Essence : 85 % du budget utilisé/);
    expect(link(/^Maëlle doit 23,40/)).toHaveAttribute('href', `${MONTH}/tracking`);
  });

  it('has no section when nothing needs attention', async () => {
    await home(loaded(november({ txns: [] })));
    expect(screen.queryByText('À surveiller')).toBeNull();
  });

  it('envelopes give their values in text and to screen readers, and open their transactions', async () => {
    await home();
    text('Budget dépassé de 20,00 €');
    expect(link(/^Courses, 105 %, 420,00 € dépensés sur 400,00 €, Budget dépassé de 20,00 €/)).toHaveAttribute('href', `${MONTH}/envelope/Courses`);
    link(/^Essence, 85 %.*Bientôt épuisée/);
  });
});

describe('Analysis (spec 005 US6)', () => {
  it('compares groups and categories, with the same values in text and for screen readers', async () => {
    await home();
    link('Communes récurrentes, prévu : 1 900,00 euros, voir le détail');
    link('Communes récurrentes, réel : 1 590,00 euros, voir le détail');
    link('Alimentation, réel : 420,00 euros, voir le détail');
    link('Sans catégorie, prévu : 255,00 euros, voir le détail');
    link('Non affectée, réel : 30,00 euros, voir le détail');
    link('Privé, réel : 12,00 euros, voir le détail');
  });

  it('gives the unplanned share and its largest items', async () => {
    await home();
    text('1,8 % des dépenses étaient imprévues');
    expect(screen.getAllByRole('link', { name: /^Restaurant, 30,00/ })).toHaveLength(2); // unplanned and recent
  });

  it('shows savings per member, and what is not tracked', async () => {
    await home();
    text('0 % pour l’instant, 6,7 % prévu');
    link('Épargne prévue, Maëlle : 150,00 euros, voir le détail');
    text('1 ligne d’épargne non suivie');
  });

  it('a member’s view keeps their savings and transactions, and names household sections', async () => {
    await home();
    await userEvent.click(screen.getByRole('radio', { name: 'Fabien' }));
    link('Épargne prévue, Fabien : 150,00 euros, voir le détail');
    expect(screen.queryByRole('link', { name: /^Épargne prévue, Maëlle/ })).toBeNull();
    text('Prévu et réel par groupe · foyer');
    text('Prévu et imprévu · foyer');
    text('Dernières dépenses');
  });

  it('opens a transaction and the whole list', async () => {
    await home();
    expect(link(/^Leclerc, 420,00/)).toHaveAttribute('href', `${ROOT}/transactions/Leclerc?monthStart=${START}`);
    expect(link('Tout voir')).toHaveAttribute('href', `${MONTH}/transactions`);
  });

  it('explains empty sections', async () => {
    const input = november();
    await home(loaded({ ...input, lines: input.lines.filter((l) => l.kind !== 'savings'), txns: input.txns.filter((t) => t.isPlanned) }));
    text(/Aucun imprévu/);
    text(/Aucune épargne prévue/);
  });
});

describe('Breakdown (spec 005 US5)', () => {
  it('every figure opens a list whose total is that figure', async () => {
    const { router } = await home();
    const figures = screen.getAllByRole('link', { name: /, voir le détail$/ }).map((a) => ({ label: a.querySelector('.sr-only')!.textContent, href: a.getAttribute('href')! }));
    // Headline (5 + 3 per member), groups and categories on both sides, unplanned, savings.
    expect(figures.length).toBeGreaterThan(25);
    for (const { label, href } of figures) {
      // Nothing personal in an address: ids and figure names only.
      expect(decodeURIComponent(href).replace(BUDGET_ID, '')).not.toMatch(/€|\d{5,}|Salaire|Maëlle/);
      await act(() => router.navigate(href));
      const amount = / : (.+), voir le détail$/.exec(label)![1]!.replace(/\s/g, ' ');
      expect([label, screen.getByTestId('breakdown-total').textContent!.replace(/\s/g, ' ')]).toEqual([label, expect.stringContaining(amount)]);
    }
  });

  it('lists what is behind, private lines as one amount, and a row takes the panel’s place', async () => {
    const { router } = await home();
    await userEvent.click(link(/^Dépensé : 1 632,00 euros/));
    const panel = within(await screen.findByRole('dialog', { name: 'Dépensé' }));
    panel.getByText('Privé · Fabien');
    expect(panel.queryByText(/Surprise|Bijoutier/)).toBeNull();
    await userEvent.click(panel.getByRole('link', { name: /^Restaurant/ }));
    expect(router.state.location.pathname).toBe(`${ROOT}/transactions/Restaurant`);
    await act(() => router.navigate(-1));
    expect(router.state.location.pathname).toBe(ROOT);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('explains when the detail is not available, and closes to the month asked for', async () => {
    const october = '2026-10-01';
    const { router } = await renderAt(routes, `${ROOT}/breakdown?month=${october}&figure=nonsense`, loaded(november()));
    text(/pas encore disponible/);
    await userEvent.click(screen.getByRole('button', { name: 'Fermer' }));
    expect(router.state.location.pathname + router.state.location.search).toBe(`${ROOT}?month=${october}`);
  });
});

describe('No plan (spec 005 US2)', () => {
  const noPlan = (invite: Partial<NoPlan['invite']> = {}): NoPlan => ({
    state: 'no_plan',
    monthStart: START,
    monthEnd: END,
    tag: '0',
    invite: { copyFrom: '2026-10-01', canCreate: true, ...invite },
  });
  const empty = (data: NoPlan) => home([[dashboardKeys.month(BUDGET_ID, START), data]]);
  beforeEach(() => {
    freeze('2026-11-01T10:00:00Z');
    api.month.mockResolvedValue({ notModified: false, etag: '"1"', data: serverDashboard(november()) });
  });

  it('creates from the named month in one click and shows its dashboard', async () => {
    create.mockResolvedValue(serverMonth(november()));
    await empty(noPlan());
    await userEvent.click(screen.getByRole('button', { name: 'Créer à partir de Octobre 2026' }));
    await screen.findByText('1 050,00 €');
    expect(create.mock.calls).toEqual([[BUDGET_ID, { periodStart: START, source: { kind: 'month', monthStart: '2026-10-01', includeOneOff: false } }]]);
  });

  it('shows the partner’s month when they were faster', async () => {
    create.mockRejectedValue(new ApiError('MONTH_EXISTS', 409));
    await empty(noPlan());
    await userEvent.click(screen.getByRole('button', { name: /Créer à partir/ }));
    await screen.findByText('1 050,00 €');
    expect(screen.queryByText(/existe déjà/)).toBeNull();
  });

  it('cannot create offline, and says why', async () => {
    await empty(noPlan());
    act(() => onlineManager.setOnline(false));
    expect(screen.getByRole('button', { name: /Créer à partir/ })).toBeDisabled();
    text('Une connexion est nécessaire pour créer le mois.');
  });

  it('offers a viewer nothing to create', async () => {
    await empty(noPlan({ canCreate: false }));
    text(/dès qu’un membre l’aura créé/);
    expect(screen.queryByRole('button', { name: /Créer|zéro|Importer/ })).toBeNull();
  });

  it('without an earlier month, starts from scratch or imports', async () => {
    await empty(noPlan({ copyFrom: null }));
    expect(link('Partir de zéro')).toHaveAttribute('href', `${ROOT}/months/new?period=${START}&source=scratch`);
    expect(link('Importer un tableur')).toHaveAttribute('href', `${ROOT}/months/import`);
  });

  it('invites above the figures when the month only holds an income', async () => {
    await home(loaded(november({ lines: [], txns: [] }), { planInvite: { copyFrom: '2026-10-01', canCreate: true } }));
    screen.getByRole('button', { name: /Créer à partir/ });
    link('Revenus : 4 500,00 euros, voir le détail');
  });
});

/** Each share: 500 + 200 + 100 + 150 = 950,00 €. */
describe('Transfer done (spec 005 US4)', () => {
  const markedAt = '2026-11-03T10:00:00.000Z';
  const done = (membershipId: string, amount: bigint) => november({ transfers: [{ membershipId, amount, markedAt }] });
  const box = () => screen.getByRole('checkbox', { name: /^Virement fait/ });

  it('ticks my own transfer with the amount shown; the partner’s is read-only', async () => {
    api.markTransfer.mockResolvedValue({ doneMinor: '95000', doneAt: markedAt });
    await home();
    expect(screen.getAllByRole('checkbox')).toHaveLength(1);
    text('Pas encore fait'); // Fabien
    expect(box()).not.toBeChecked();
    await userEvent.click(box());
    expect(api.markTransfer).toHaveBeenCalledWith(BUDGET_ID, START, '95000');
    await waitFor(() => expect(box()).toBeChecked());
    text('Fait le 3 nov.');
  });

  it('unticks', async () => {
    api.unmarkTransfer.mockResolvedValue(undefined);
    await home(loaded(done(MAELLE, 95000n)));
    await userEvent.click(box());
    await waitFor(() => expect(box()).not.toBeChecked());
    expect(api.unmarkTransfer).toHaveBeenCalledWith(BUDGET_ID, START);
  });

  it('says what is missing or in excess when the plan moved, and lets me catch up', async () => {
    api.markTransfer.mockResolvedValue({ doneMinor: '95000', doneAt: markedAt });
    await home(loaded(done(MAELLE, 94000n)));
    text('Encore 10,00 € à virer');
    await userEvent.click(screen.getByRole('button', { name: 'J’ai ajusté mon virement' }));
    await waitFor(() => expect(screen.queryByText('Encore 10,00 € à virer')).toBeNull());
  });

  it('shows the partner’s excess', async () => {
    await home(loaded(done(FABIEN, 97000n)));
    text('20,00 € virés en trop');
  });

  it('is disabled offline, with the reason', async () => {
    await home();
    act(() => onlineManager.setOnline(false));
    expect(box()).toBeDisabled();
    text('Une connexion est nécessaire pour cocher le virement.');
  });

  it('shows the new amount and stays unticked when it changed meanwhile', async () => {
    api.markTransfer.mockRejectedValue(new ApiError('STALE_STATE', 409));
    const input = november();
    const lines = input.lines.map((l) => (l.id === 'Loyer' ? { ...l, planned: 102000n, shares: { [MAELLE]: 51000n, [FABIEN]: 51000n } } : l));
    api.month.mockResolvedValue({ notModified: false, etag: '"2"', data: serverDashboard({ ...input, lines }, MAELLE, '2') });
    await home();
    await userEvent.click(box());
    await screen.findByRole('link', { name: /^Virement au compte joint, Maëlle : 960,00 euros/ });
    expect(box()).not.toBeChecked();
    text(/Le montant vient de changer/);
  });

  it('cannot be changed once the month is closed', async () => {
    await home(loaded({ ...done(MAELLE, 95000n), status: 'closed' }));
    expect(screen.queryByRole('checkbox')).toBeNull();
    text('Fait le 3 nov.');
  });
});

describe('Past months and trends (spec 005 US7)', () => {
  const month = (monthStart: string, monthEnd: string, n: number): TrendsView['months'][number] => ({
    monthStart,
    monthEnd,
    status: 'closed',
    plannedMinor: String(200000 + n),
    spentMinor: String(190000 + n),
    countedIncomeMinor: '450000',
    savedMinor: '30000',
  });
  const trends = (over: Partial<TrendsView> = {}): TrendsView => ({
    tag: '1',
    months: [month('2026-10-01', '2026-10-31', 0), month(START, '2026-11-30', 100)],
    changes: [
      { categoryId: 'food', currentMinor: '42000', previousMinor: '30000', permille: 400 },
      { categoryId: 'housing', currentMinor: '100000', previousMinor: '0', permille: null },
    ],
    comparedDays: null,
    ...over,
  });
  const listItem = (start: string, end: string) => ({ start, end, status: 'closed', members: [] });
  const months = { pages: [{ months: [listItem('2026-12-01', '2026-12-31'), listItem(START, '2026-11-30'), listItem('2026-10-01', '2026-10-31')], nextCursor: null }], pageParams: [null] };
  const closed = november({ status: 'closed' });
  const past = (view: TrendsView = trends()) =>
    home(
      [
        ...loaded(closed),
        [dashboardKeys.trends(BUDGET_ID, START), view],
        [planningKeys.months(BUDGET_ID), months],
        [dashboardKeys.month(BUDGET_ID, '2026-10-01'), { ...serverDashboard(closed), monthStart: '2026-10-01', monthEnd: '2026-10-31' }],
        [dashboardKeys.month(BUDGET_ID, '2026-12-01'), { ...serverDashboard(november()), monthStart: '2026-12-01', monthEnd: '2026-12-31' }],
      ],
      household({ currentMonth: { start: '2026-12-01', end: '2026-12-31' } }),
      `?month=${START}`,
    );
  const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));
  beforeEach(() => void freeze('2026-12-05T10:00:00Z'));

  it('a closed month is final, and one click goes back to the current month', async () => {
    await past();
    text('Clôturé · Chiffres définitifs');
    expect(screen.queryByText(/jours? restant/)).toBeNull();
    // Income 4 500 − loyer 1 000 − courses 420 − essence 170 − untracked 300 + 55 − private 12 − unassigned 30.
    link('Reste du mois : 2 513,00 euros, voir le détail');
    await press('Revenir au mois en cours');
    text('Décembre 2026');
    expect(screen.queryByRole('button', { name: 'Revenir au mois en cours' })).toBeNull();
  });

  it('moves to the previous and next existing month, and Back returns', async () => {
    const { router } = await past();
    await press('Mois précédent');
    text('Octobre 2026');
    expect(screen.queryByRole('button', { name: 'Mois précédent' })).toBeNull();
    await press('Mois suivant');
    link('Novembre 2026, voir tous les mois');
    await act(() => router.navigate(-1));
    text('Octobre 2026');
  });

  it('gives trends in text, with the categories that changed most', async () => {
    await past();
    link(/^Octobre 2026 : dépensé 1 900,00 €, prévu 2 000,00 €/);
    text('Alimentation +40 %');
    text('300,00 € → 420,00 €');
    text('Logement : nouveau');
    text('Comparé au mois précédent');
  });

  it('says how many days are compared while the month runs', async () => {
    await past(trends({ comparedDays: 12 }));
    text('Comparé aux 12 premiers jours du mois précédent');
  });

  it('with one month, says trends start next month', async () => {
    await past(trends({ months: [month(START, '2026-11-30', 0)], changes: [] }));
    text('Les tendances apparaîtront dès le mois prochain.');
  });
});

describe('Dates of a month', () => {
  const t = i18n.t.bind(i18n);
  const nov = { start: '2026-11-01', end: '2026-11-30' };

  it('counts the days after today', () => {
    const at = (today: string, status: 'draft' | 'active' | 'closed' = 'active') => daysText(t, nov, status, today, 'fr');
    expect(at('2026-11-12')).toBe('18 jours restants');
    expect(at('2026-11-29')).toBe('1 jour restant');
    expect(at('2026-11-30')).toBe('Dernier jour');
    expect(at('2026-12-01')).toBe('Terminé, pas encore clôturé');
    expect(at('2026-10-31')).toBe('Commence le 1 nov.');
    expect(at('2026-11-12', 'closed')).toBe('Chiffres définitifs');
  });

  it('finds the month of today even when the saved budget is from last month', () => {
    const saved = { currentMonth: nov, monthStartDay: 1, pendingMonthStartDay: null };
    expect(currentMonthOf(saved, '2026-11-12')).toEqual(nov);
    expect(currentMonthOf(saved, '2026-12-05')).toEqual({ start: '2026-12-01', end: '2026-12-31' });
    // The 25th becomes the start day from December on: December starts with a transition month.
    const pending = { ...saved, pendingMonthStartDay: { startDay: 25, effectiveFrom: '2026-12-01' } };
    expect(currentMonthOf(pending, '2026-12-05')).toEqual({ start: '2026-12-01', end: '2026-12-24' });
  });
});
