import { fireEvent, screen } from '@testing-library/react-native';
import type { TrendsView } from '@two-cents/shared/contracts';

import BudgetHome from '@/app/(app)/budgets/[budgetId]/index';
import { planningKeys } from '@/features/planning/query-keys';

import { resetRouter } from '../../../test/router-mock';
import { currentMonthOf, daysText } from './month-dates';
import { dashboardKeys } from './query-keys';
import { BUDGET_ID, freeze, household, loaded, november, renderWith, serverDashboard, START } from './test-utils';
import i18n from '@/i18n';

jest.mock('expo-router', () => jest.requireActual('../../../test/router-mock'));
jest.mock('@/features/planning/api', () => ({ planningApi: { createMonth: jest.fn(), months: jest.fn(async () => ({ months: [], nextCursor: null })) } }));
jest.mock('@/features/budgets/api', () => ({ budgetsApi: { open: jest.fn(async () => undefined) } }));
jest.mock('./api', () => ({
  dashboardApi: { month: jest.fn(), trends: jest.fn(async () => { throw new Error('none'); }), markTransfer: jest.fn(), unmarkTransfer: jest.fn(), recap: jest.fn(), setRecap: jest.fn() },
}));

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

const december = household({ currentMonth: { start: '2026-12-01', end: '2026-12-31' } });
const closed = november({ status: 'closed' });
const cache = (t: TrendsView = trends()): [readonly unknown[], unknown][] => [
  ...loaded(closed),
  [dashboardKeys.trends(BUDGET_ID, START), t],
  [planningKeys.months(BUDGET_ID), months],
  [dashboardKeys.month(BUDGET_ID, '2026-10-01'), { ...serverDashboard(closed), monthStart: '2026-10-01', monthEnd: '2026-10-31' }],
  [dashboardKeys.month(BUDGET_ID, '2026-12-01'), { ...serverDashboard(november()), monthStart: '2026-12-01', monthEnd: '2026-12-31' }],
];

describe('Past months and trends (US7)', () => {
  beforeEach(() => {
    freeze('2026-12-05T10:00:00Z');
    resetRouter({ budgetId: BUDGET_ID, month: START });
  });
  afterEach(() => jest.useRealTimers());

  it('a closed month is final, without days left, and one tap goes back to the current month', async () => {
    await renderWith(<BudgetHome />, cache(), december);
    expect(screen.getByText('Clôturé · Chiffres définitifs')).toBeTruthy();
    expect(screen.queryByText(/jours? restant/)).toBeNull();
    // Income 4 500 − loyer 1 000 − courses 420 − essence 170 − untracked 300 + 55 − private 12 − unassigned 30.
    expect(screen.getByLabelText('Reste du mois : 2 513,00 euros, voir le détail')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Revenir au mois en cours' }));
    expect(screen.getByText('Décembre 2026')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Revenir au mois en cours' })).toBeNull();
  });

  it('moves to the previous and next existing month', async () => {
    await renderWith(<BudgetHome />, cache(), december);
    await fireEvent.press(screen.getByRole('button', { name: 'Mois précédent' }));
    expect(screen.getByText('Octobre 2026')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Mois précédent' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Mois suivant' }));
    expect(screen.getByRole('button', { name: 'Novembre 2026, voir tous les mois' })).toBeTruthy();
  });

  it('gives trends in text, with the categories that changed most', async () => {
    await renderWith(<BudgetHome />, cache(), december);
    expect(screen.getByLabelText(/^Octobre 2026 : dépensé 1 900,00 €, prévu 2 000,00 €/)).toBeTruthy();
    expect(screen.getByText('Alimentation +40 %')).toBeTruthy();
    expect(screen.getByText('300,00 € → 420,00 €')).toBeTruthy();
    expect(screen.getByText('Logement : nouveau')).toBeTruthy();
    expect(screen.getByText('Comparé au mois précédent')).toBeTruthy();
  });

  it('says how many days are compared while the month runs', async () => {
    await renderWith(<BudgetHome />, cache(trends({ comparedDays: 12 })), december);
    expect(screen.getByText('Comparé aux 12 premiers jours du mois précédent')).toBeTruthy();
  });

  it('with one month, says trends start next month', async () => {
    await renderWith(<BudgetHome />, cache(trends({ months: [month(START, '2026-11-30', 0)], changes: [] })), december);
    expect(screen.getByText('Les tendances apparaîtront dès le mois prochain.')).toBeTruthy();
  });
});

describe('Dates of a month', () => {
  const t = i18n.t.bind(i18n);
  const nov = { start: '2026-11-01', end: '2026-11-30' };
  beforeAll(() => i18n.changeLanguage('fr'));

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
