import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { onlineManager } from '@tanstack/react-query';
import type { NoPlan } from '@two-cents/shared/contracts';

import BudgetHome from '@/app/(app)/budgets/[budgetId]/index';
import { ApiError } from '@/auth/api-client';
import { planningApi } from '@/features/planning/api';

import { resetRouter, router } from '../../../test/router-mock';
import { dashboardApi } from './api';
import { dashboardKeys } from './query-keys';
import { BUDGET_ID, END, freeze, loaded, november, renderWith, serverDashboard, serverMonth, START } from './test-utils';

jest.mock('expo-router', () => jest.requireActual('../../../test/router-mock'));
jest.mock('@/features/planning/api', () => ({ planningApi: { createMonth: jest.fn(), months: jest.fn(async () => ({ months: [], nextCursor: null })) } }));
jest.mock('@/features/budgets/api', () => ({ budgetsApi: { open: jest.fn(async () => undefined) } }));
jest.mock('./api', () => ({
  dashboardApi: { month: jest.fn(), trends: jest.fn(async () => { throw new Error('none'); }), markTransfer: jest.fn(), unmarkTransfer: jest.fn(), recap: jest.fn(), setRecap: jest.fn() },
}));

const noPlan = (invite: Partial<NoPlan['invite']> = {}): NoPlan => ({
  state: 'no_plan',
  monthStart: START,
  monthEnd: END,
  tag: '0',
  invite: { copyFrom: '2026-10-01', canCreate: true, ...invite },
});
const home = (data: NoPlan) => renderWith(<BudgetHome />, [[dashboardKeys.month(BUDGET_ID, START), data]]);
const create = planningApi.createMonth as jest.Mock;

describe('No plan (US2)', () => {
  beforeEach(() => {
    freeze('2026-11-01T10:00:00Z');
    resetRouter({ budgetId: BUDGET_ID });
    create.mockReset();
    (dashboardApi.month as jest.Mock).mockResolvedValue({ notModified: false, etag: '"1"', data: serverDashboard(november()) });
  });
  afterEach(() => {
    jest.useRealTimers();
    onlineManager.setOnline(true);
  });

  it('creates from the named month in one tap and shows its dashboard', async () => {
    create.mockResolvedValue(serverMonth(november()));
    await home(noPlan());
    await fireEvent.press(screen.getByRole('button', { name: 'Créer à partir de Octobre 2026' }));
    await waitFor(() => expect(screen.getByText('1 050,00 €')).toBeTruthy());
    expect(create.mock.calls).toEqual([
      [BUDGET_ID, { periodStart: START, source: { kind: 'month', monthStart: '2026-10-01', includeOneOff: false } }],
    ]);
  });

  it('shows the partner’s month when they were faster', async () => {
    create.mockRejectedValue(new ApiError('MONTH_EXISTS', 409));
    await home(noPlan());
    await fireEvent.press(screen.getByRole('button', { name: /Créer à partir/ }));
    await waitFor(() => expect(screen.getByText('1 050,00 €')).toBeTruthy());
    expect(screen.queryByText(/existe déjà/)).toBeNull();
  });

  it('cannot create offline, and says why', async () => {
    await home(noPlan());
    await act(async () => onlineManager.setOnline(false));
    expect(screen.getByRole('button', { name: /Créer à partir/ })).toBeDisabled();
    expect(screen.getByText('Une connexion est nécessaire pour créer le mois.')).toBeTruthy();
  });

  it('offers a viewer nothing to create', async () => {
    await home(noPlan({ canCreate: false }));
    expect(screen.getByText(/dès qu’un membre l’aura créé/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Créer|zéro|Importer/ })).toBeNull();
  });

  it('without an earlier month, starts from scratch or imports', async () => {
    await home(noPlan({ copyFrom: null }));
    await fireEvent.press(screen.getByRole('button', { name: 'Partir de zéro' }));
    expect(router.push).toHaveBeenLastCalledWith(`/budgets/${BUDGET_ID}/months/new?period=${START}&source=scratch`);
    await fireEvent.press(screen.getByRole('button', { name: 'Importer un tableur' }));
    expect(router.push).toHaveBeenLastCalledWith(`/budgets/${BUDGET_ID}/months/import`);
  });

  it('invites above the figures when the month only holds an income', async () => {
    const empty = november({ lines: [], txns: [] });
    await renderWith(<BudgetHome />, loaded(empty, { planInvite: { copyFrom: '2026-10-01', canCreate: true } }));
    expect(screen.getByRole('button', { name: /Créer à partir/ })).toBeTruthy();
    expect(screen.getByLabelText('Revenus : 4 500,00 euros, voir le détail')).toBeTruthy();
  });
});
