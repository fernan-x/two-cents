import { fireEvent, screen } from '@testing-library/react-native';

import BudgetHome from '@/app/(app)/budgets/[budgetId]/index';

import { resetRouter, router } from '../../../test/router-mock';
import { BUDGET_ID, FABIEN, freeze, loaded, MAELLE, november, renderWith, START } from './test-utils';

jest.mock('expo-router', () => jest.requireActual('../../../test/router-mock'));
jest.mock('@/features/planning/api', () => ({ planningApi: { createMonth: jest.fn(), months: jest.fn(async () => ({ months: [], nextCursor: null })) } }));
jest.mock('@/features/budgets/api', () => ({ budgetsApi: { open: jest.fn(async () => undefined) } }));
jest.mock('./api', () => ({
  dashboardApi: { month: jest.fn(), trends: jest.fn(async () => { throw new Error('none'); }), markTransfer: jest.fn(), unmarkTransfer: jest.fn(), recap: jest.fn(), setRecap: jest.fn() },
}));

const month = `/budgets/${BUDGET_ID}/months/${START}`;

describe('Alerts and envelopes (US3)', () => {
  beforeEach(() => {
    freeze('2026-11-12T10:00:00Z');
    resetRouter({ budgetId: BUDGET_ID });
  });
  afterEach(() => jest.useRealTimers());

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
    await renderWith(<BudgetHome />, loaded(busy));
    const alert = (name: RegExp) => screen.queryByRole('button', { name });
    expect(alert(/^Maëlle : le plan dépasse les revenus de 50,00/)).toBeTruthy();
    expect(alert(/^Courses : budget dépassé de 20,00/)).toBeTruthy();
    expect(alert(/^Livret : attendu le 5 nov/)).toBeTruthy();
    expect(alert(/^Essence : 85/)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: '2 autres' }));
    expect(alert(/^Essence : 85 % du budget utilisé/)).toBeTruthy();

    for (const [name, path] of [
      [/^Maëlle : le plan/, month],
      [/^Courses : budget/, `${month}/envelope/Courses`],
      [/^Livret : attendu/, `${month}/tracking`],
      [/^Maëlle doit 23,40/, `${month}/tracking`],
    ] as const) {
      await fireEvent.press(screen.getByRole('button', { name }));
      expect(router.push).toHaveBeenLastCalledWith(path);
    }
  });

  it('has no section when nothing needs attention', async () => {
    await renderWith(<BudgetHome />, loaded(november({ txns: [] })));
    expect(screen.queryByText('À surveiller')).toBeNull();
  });

  it('envelopes give their values in text and to screen readers, and open their transactions', async () => {
    await renderWith(<BudgetHome />, loaded(november()));
    expect(screen.getByText('Budget dépassé de 20,00 €')).toBeTruthy();
    const courses = screen.getByRole('button', { name: /^Courses, 105 %, 420,00 € dépensés sur 400,00 €, Budget dépassé de 20,00 €/ });
    expect(courses.props.accessibilityValue).toMatchObject({ min: 0, max: 100, now: 100 });
    await fireEvent.press(courses);
    expect(router.push).toHaveBeenLastCalledWith(`${month}/envelope/Courses`);
    expect(screen.getByRole('button', { name: /^Essence, 85 %.*Bientôt épuisée/ })).toBeTruthy();
  });
});
