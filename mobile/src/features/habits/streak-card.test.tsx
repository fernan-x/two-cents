import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { onlineManager } from '@tanstack/react-query';

import BudgetHome from '@/app/(app)/budgets/[budgetId]/index';
import { ApiError } from '@/auth/api-client';
import { budgetDetail } from '@/features/budgets/test-utils';
import { BUDGET_ID, freeze, household, loaded, november, renderWith } from '@/features/dashboard/test-utils';
import { type CreateVars, registerTrackingMutations, runTrackingMutation, trackingMutations } from '@/features/tracking/mutations';

import { resetRouter, router } from '../../../test/router-mock';
import { habitsApi } from './api';
import { habitsKeys } from './query-keys';
import { habitsEntry, habitsView } from './test-utils';

jest.mock('expo-router', () => jest.requireActual('../../../test/router-mock'));
jest.mock('@/features/planning/api', () => ({ planningApi: { months: jest.fn(async () => ({ months: [], nextCursor: null })) } }));
jest.mock('@/features/budgets/api', () => ({ budgetsApi: { open: jest.fn(async () => undefined) } }));
jest.mock('@/features/tracking/api', () => ({ trackingApi: { putTransaction: jest.fn(() => new Promise(() => undefined)) } }));
jest.mock('@/features/dashboard/api', () => ({
  dashboardApi: { month: jest.fn(), trends: jest.fn(async () => { throw new Error('none'); }) },
}));
jest.mock('./api', () => ({ habitsApi: { view: jest.fn(), confirmDay: jest.fn() } }));

const confirmDay = habitsApi.confirmDay as jest.Mock;

describe('Streak on the dashboard (US1)', () => {
  beforeEach(() => {
    freeze('2026-11-28T10:00:00Z');
    resetRouter({ budgetId: BUDGET_ID });
    confirmDay.mockReset();
  });
  afterEach(() => {
    jest.useRealTimers();
    onlineManager.setOnline(true);
  });
  const home = async (over: Parameters<typeof habitsEntry>[0] = {}, detail = household()) => {
    const client = await renderWith(<BudgetHome />, [...loaded(november({ today: '2026-11-28' })), habitsEntry({ preferences: { ...habitsView().preferences, mascot: false }, ...over })], detail);
    registerTrackingMutations(client);
    return client;
  };
  const nothing = () => screen.queryByRole('button', { name: 'Rien dépensé aujourd’hui' });

  it('shows the streak, the record and the free pass in words', async () => {
    await home({ streak: { current: 12, best: 20, checkedInToday: true, passUsedOn: '2026-11-25' } });
    expect(screen.getByText('12 jours de suite, ensemble')).toBeTruthy();
    expect(screen.getByText('Record : 20 jours')).toBeTruthy();
    expect(screen.getByText(/Jour de pause utilisé cette semaine/)).toBeTruthy();
    expect(screen.getByText('C’est noté pour aujourd’hui.')).toBeTruthy();
    expect(nothing()).toBeNull();
  });

  it('confirms "nothing spent" at once, offline included, and sends it once', async () => {
    onlineManager.setOnline(false);
    confirmDay.mockResolvedValue(habitsView({ streak: { current: 13, best: 20, checkedInToday: true, passUsedOn: null } }));
    const client = await home();
    await fireEvent.press(nothing()!);
    await waitFor(() => expect(screen.getByText('13 jours de suite, ensemble')).toBeTruthy());
    expect(nothing()).toBeNull();
    expect(confirmDay).not.toHaveBeenCalled();
    expect(trackingMutations(client).pending).toHaveLength(1);
    await act(async () => {
      onlineManager.setOnline(true);
      await client.resumePausedMutations();
    });
    expect(confirmDay.mock.calls).toEqual([[BUDGET_ID, '2026-11-28']]);
  });

  it('a transaction recorded offline counts at once', async () => {
    const client = await home();
    await act(async () => {
      void runTrackingMutation<CreateVars>(client, 'create', {
        budgetId: BUDGET_ID, monthStart: '2026-11-01', txnId: 't9', currency: 'EUR',
        body: { date: '2026-11-28', amountMinor: '100', label: 'Pain', payer: { kind: 'joint' }, parts: [], origin: 'quick_add' },
      }).catch(() => undefined);
    });
    await waitFor(() => expect(screen.getByText('13 jours de suite, ensemble')).toBeTruthy());
  });

  it('asks again when a new day began since the figures were saved', async () => {
    await home({ today: '2026-11-27', streak: { current: 12, best: 20, checkedInToday: true, passUsedOn: null } });
    expect(nothing()).toBeTruthy();
  });

  it('offers to correct a day left empty by a deletion', async () => {
    confirmDay.mockResolvedValue(habitsView());
    await home({ correctableDay: '2026-11-26' });
    await fireEvent.press(screen.getByRole('button', { name: /^Rien dépensé le 26 nov/ }));
    await waitFor(() => expect(confirmDay).toHaveBeenCalledWith(BUDGET_ID, '2026-11-26'));
  });

  it('is only read by a Viewer, and hidden for who turned it off', async () => {
    await home({}, { ...budgetDetail('viewer'), members: household().members });
    expect(screen.getByText('12 jours de suite, ensemble')).toBeTruthy();
    expect(nothing()).toBeNull();
    await screen.unmount();
    await home({ preferences: { ...habitsView().preferences, streak: false } });
    expect(screen.queryByText(/jours de suite/)).toBeNull();
  });

  it('never blocks the dashboard when it cannot load', async () => {
    (habitsApi.view as jest.Mock).mockRejectedValue(new ApiError('NETWORK', 0));
    const client = await home();
    await act(async () => client.removeQueries({ queryKey: habitsKeys.view(BUDGET_ID) }));
    expect(screen.getByText('1 050,00 €')).toBeTruthy();
  });

  it('invites to the review, and shows the badge of a reviewed month', async () => {
    await home({ review: { monthStart: '2026-11-01', monthEnd: '2026-11-30' } });
    await fireEvent.press(screen.getByRole('button', { name: 'Faire le bilan de Novembre 2026' }));
    expect(router.push).toHaveBeenCalledWith(`/budgets/${BUDGET_ID}/months/2026-11-01/review`);
    await screen.unmount();
    await renderWith(<BudgetHome />, [...loaded(november({ status: 'closed' })), habitsEntry({ reviewedMonths: ['2026-11-01'] })]);
    expect(screen.getByLabelText('Badge du bilan')).toBeTruthy();
  });
});
