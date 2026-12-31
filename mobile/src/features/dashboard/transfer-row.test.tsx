import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { onlineManager } from '@tanstack/react-query';

import BudgetHome from '@/app/(app)/budgets/[budgetId]/index';
import { ApiError } from '@/auth/api-client';

import { resetRouter } from '../../../test/router-mock';
import { dashboardApi } from './api';
import { BUDGET_ID, FABIEN, freeze, loaded, MAELLE, november, renderWith, serverDashboard, START } from './test-utils';

jest.mock('expo-router', () => jest.requireActual('../../../test/router-mock'));
jest.mock('@/features/planning/api', () => ({ planningApi: { createMonth: jest.fn(), months: jest.fn(async () => ({ months: [], nextCursor: null })) } }));
jest.mock('@/features/budgets/api', () => ({ budgetsApi: { open: jest.fn(async () => undefined) } }));
jest.mock('./api', () => ({
  dashboardApi: { month: jest.fn(), trends: jest.fn(async () => { throw new Error('none'); }), markTransfer: jest.fn(), unmarkTransfer: jest.fn(), recap: jest.fn(), setRecap: jest.fn() },
}));

const markedAt = '2026-11-03T10:00:00.000Z';
const done = (membershipId: string, amount: bigint) => november({ transfers: [{ membershipId, amount, markedAt }] });
const home = (input = november()) => renderWith(<BudgetHome />, loaded(input));
const box = () => screen.getByRole('checkbox', { name: /^Virement fait/ });

/** Each share: 500 + 200 + 100 + 150 = 950,00 €. */
describe('Transfer done (US4)', () => {
  beforeEach(() => {
    freeze('2026-11-12T10:00:00Z');
    resetRouter({ budgetId: BUDGET_ID });
    for (const fn of Object.values(dashboardApi)) (fn as jest.Mock).mockReset();
    (dashboardApi.month as jest.Mock).mockResolvedValue({ notModified: true, etag: null });
  });
  afterEach(() => {
    jest.useRealTimers();
    onlineManager.setOnline(true);
  });

  it('ticks my own transfer with the amount shown; the partner’s is read-only', async () => {
    (dashboardApi.markTransfer as jest.Mock).mockResolvedValue({ doneMinor: '95000', doneAt: markedAt });
    await home();
    expect(screen.getAllByRole('checkbox')).toHaveLength(1);
    expect(screen.getByText('Pas encore fait')).toBeTruthy(); // Fabien
    expect(box()).not.toBeChecked();
    await fireEvent.press(box());
    expect(dashboardApi.markTransfer).toHaveBeenCalledWith(BUDGET_ID, START, '95000');
    await waitFor(() => expect(box()).toBeChecked());
    expect(screen.getByText('Fait le 3 nov.')).toBeTruthy();
  });

  it('unticks', async () => {
    (dashboardApi.unmarkTransfer as jest.Mock).mockResolvedValue(undefined);
    await home(done(MAELLE, 95000n));
    await fireEvent.press(box());
    await waitFor(() => expect(box()).not.toBeChecked());
    expect(dashboardApi.unmarkTransfer).toHaveBeenCalledWith(BUDGET_ID, START);
  });

  it('says what is missing or in excess when the plan moved, and lets me catch up', async () => {
    (dashboardApi.markTransfer as jest.Mock).mockResolvedValue({ doneMinor: '95000', doneAt: markedAt });
    await home(done(MAELLE, 94000n));
    expect(screen.getByText('Encore 10,00 € à virer')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'J’ai ajusté mon virement' }));
    await waitFor(() => expect(screen.queryByText('Encore 10,00 € à virer')).toBeNull());
  });

  it('shows the partner’s excess', async () => {
    await home(done(FABIEN, 97000n));
    expect(screen.getByText('20,00 € virés en trop')).toBeTruthy();
  });

  it('is disabled offline, with the reason', async () => {
    await home();
    await act(async () => onlineManager.setOnline(false));
    expect(box()).toBeDisabled();
    expect(screen.getByText('Une connexion est nécessaire pour cocher le virement.')).toBeTruthy();
  });

  it('shows the new amount and stays unticked when it changed under my finger', async () => {
    (dashboardApi.markTransfer as jest.Mock).mockRejectedValue(new ApiError('STALE_STATE', 409));
    const input = november();
    const lines = input.lines.map((l) => (l.id === 'Loyer' ? { ...l, planned: 102000n, shares: { [MAELLE]: 51000n, [FABIEN]: 51000n } } : l));
    (dashboardApi.month as jest.Mock).mockResolvedValue({ notModified: false, etag: '"2"', data: serverDashboard({ ...input, lines }, MAELLE, '2') });
    await home();
    await fireEvent.press(box());
    await waitFor(() => expect(screen.getByLabelText(/^Virement au compte joint, Maëlle : 960,00 euros/)).toBeTruthy());
    expect(box()).not.toBeChecked();
    expect(screen.getByText(/Le montant vient de changer/)).toBeTruthy();
  });

  it('cannot be changed once the month is closed', async () => {
    await home({ ...done(MAELLE, 95000n), status: 'closed' });
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.getByText('Fait le 3 nov.')).toBeTruthy();
  });
});
