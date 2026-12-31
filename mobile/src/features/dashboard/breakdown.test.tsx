import { fireEvent, screen, within } from '@testing-library/react-native';

import BreakdownScreen from '@/app/(app)/budgets/[budgetId]/breakdown';
import BudgetHome from '@/app/(app)/budgets/[budgetId]/index';

import { resetRouter, router } from '../../../test/router-mock';
import { BUDGET_ID, freeze, loaded, november, renderWith, START } from './test-utils';

jest.mock('expo-router', () => jest.requireActual('../../../test/router-mock'));
jest.mock('@/features/planning/api', () => ({ planningApi: { createMonth: jest.fn(), months: jest.fn(async () => ({ months: [], nextCursor: null })) } }));
jest.mock('@/features/budgets/api', () => ({ budgetsApi: { open: jest.fn(async () => undefined) } }));
jest.mock('./api', () => ({
  dashboardApi: { month: jest.fn(), trends: jest.fn(async () => { throw new Error('none'); }), markTransfer: jest.fn(), unmarkTransfer: jest.fn(), recap: jest.fn(), setRecap: jest.fn() },
}));

/** Turns the address a figure opened into the params Expo Router would give the screen. */
const follow = (href: string) => {
  const [path, query] = href.split('?');
  expect(path).toBe(`/budgets/${BUDGET_ID}/breakdown`);
  resetRouter({ budgetId: BUDGET_ID, ...Object.fromEntries(new URLSearchParams(query)) });
};

describe('Drill-down (US5)', () => {
  beforeEach(() => {
    freeze('2026-11-12T10:00:00Z');
    resetRouter({ budgetId: BUDGET_ID });
  });
  afterEach(() => jest.useRealTimers());

  it('every figure opens a list whose total is that figure', async () => {
    await renderWith(<BudgetHome />, loaded(november()));
    const figures = screen.getAllByRole('button', { name: /, voir le détail$/ });
    const targets: { label: string; href: string }[] = [];
    for (const f of figures) {
      await fireEvent.press(f);
      targets.push({ label: f.props.accessibilityLabel as string, href: router.push.mock.lastCall![0] as string });
    }
    // Headline (5 + 3 per member), groups and categories on both sides, unplanned, savings.
    expect(targets.length).toBeGreaterThan(25);
    await screen.unmount();
    for (const { label, href } of targets) {
      follow(href);
      await renderWith(<BreakdownScreen />, loaded(november()));
      const amount = / : (.+), voir le détail$/.exec(label)![1];
      expect([label, within(screen.getByTestId('breakdown-total')).getByLabelText(amount)]).toBeTruthy();
      await screen.unmount();
    }
  });

  it('lists what is behind, private lines as one amount, and opens a row', async () => {
    resetRouter({ budgetId: BUDGET_ID, month: START, figure: JSON.stringify({ type: 'spent' }) });
    await renderWith(<BreakdownScreen />, loaded(november()));
    expect(screen.getByText('Privé · Fabien')).toBeTruthy();
    expect(screen.queryByText(/Surprise|Bijoutier/)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: /^Restaurant/ }));
    // The sheet closes first, so the next screen is not stacked as a sheet.
    expect(router.back).toHaveBeenCalledTimes(1);
    expect(router.push).toHaveBeenLastCalledWith(`/budgets/${BUDGET_ID}/transactions/Restaurant?monthStart=${START}`);
  });

  it('explains when the detail is not on the device', async () => {
    resetRouter({ budgetId: BUDGET_ID, month: START, figure: 'nonsense' });
    await renderWith(<BreakdownScreen />, loaded(november()));
    expect(screen.getByText(/pas encore disponible/)).toBeTruthy();
  });
});
