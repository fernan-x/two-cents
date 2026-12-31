import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import BudgetHome from '@/app/(app)/budgets/[budgetId]/index';
import { registerForPush } from '@/notifications/push-registration';

import { resetRouter } from '../../../test/router-mock';
import { dashboardApi } from './api';
import { dashboardKeys } from './query-keys';
import { RecapSetting } from './recap-setting';
import { BUDGET_ID, freeze, loaded, november, renderWith, txn } from './test-utils';

jest.mock('expo-router', () => jest.requireActual('../../../test/router-mock'));
jest.mock('@/features/planning/api', () => ({ planningApi: { createMonth: jest.fn(), months: jest.fn(async () => ({ months: [], nextCursor: null })) } }));
jest.mock('@/features/budgets/api', () => ({ budgetsApi: { open: jest.fn(async () => undefined) } }));
jest.mock('./api', () => ({
  dashboardApi: { month: jest.fn(), trends: jest.fn(async () => { throw new Error('none'); }), markTransfer: jest.fn(), unmarkTransfer: jest.fn(), recap: jest.fn(), setRecap: jest.fn() },
}));
jest.mock('@/notifications/push-registration', () => ({ registerForPush: jest.fn() }));

const push = registerForPush as jest.Mock;
const set = dashboardApi.setRecap as jest.Mock;

describe('Recap (US9)', () => {
  beforeEach(() => {
    freeze('2026-12-02T10:00:00Z');
    resetRouter({ budgetId: BUDGET_ID, month: '2026-11-01' });
    push.mockReset();
    set.mockReset().mockImplementation(async (_id, enabled) => ({ enabled }));
  });
  afterEach(() => jest.useRealTimers());

  const setting = (enabled: boolean) => renderWith(<RecapSetting budgetId={BUDGET_ID} />, [[dashboardKeys.recap(BUDGET_ID), { enabled }]]);
  const toggle = () => screen.getByLabelText('Me prévenir quand un mois est clôturé');

  it('asks for the permission when turned on', async () => {
    push.mockResolvedValue(true);
    await setting(false);
    await fireEvent(toggle(), 'valueChange', true);
    await waitFor(() => expect(toggle().props.value).toBe(true));
    expect(push).toHaveBeenCalledWith({ prompt: true });
    expect(set).toHaveBeenCalledWith(BUDGET_ID, true);
  });

  it('stays off and explains when notifications are refused', async () => {
    push.mockResolvedValue(false);
    await setting(false);
    await fireEvent(toggle(), 'valueChange', true);
    await waitFor(() => expect(screen.getByText(/Les notifications sont désactivées/)).toBeTruthy());
    expect(toggle().props.value).toBe(false);
    expect(set).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Ouvrir les réglages' })).toBeTruthy();
  });

  it('turns off without asking anything', async () => {
    await setting(true);
    await fireEvent(toggle(), 'valueChange', false);
    await waitFor(() => expect(toggle().props.value).toBe(false));
    expect(push).not.toHaveBeenCalled();
  });

  it('a closed month tells what was saved and which envelopes held', async () => {
    const input = november({ status: 'closed' });
    await renderWith(<BudgetHome />, loaded({ ...input, txns: [...input.txns, txn('Virement livret', 30000n, 'Livret')] }));
    expect(screen.getByText('Bilan de Novembre 2026')).toBeTruthy();
    expect(screen.getByText('Vous avez épargné 300,00 €.')).toBeTruthy();
    expect(screen.getByText('1 enveloppe sur 2 a tenu son budget.')).toBeTruthy();
  });

  it('falls back to planned savings when none was tracked, and an open month has no recap', async () => {
    await renderWith(<BudgetHome />, loaded(november({ status: 'closed' })));
    expect(screen.getByText('300,00 € d’épargne étaient prévus (non suivis).')).toBeTruthy();
    await screen.unmount();
    await renderWith(<BudgetHome />, loaded(november()));
    expect(screen.queryByText(/^Bilan de/)).toBeNull();
  });
});
