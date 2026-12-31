import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { onlineManager } from '@tanstack/react-query';

import BudgetHome from '@/app/(app)/budgets/[budgetId]/index';
import { ApiError } from '@/auth/api-client';

import { resetRouter, router } from '../../../test/router-mock';
import { dashboardApi } from './api';
import { dashboardKeys } from './query-keys';
import { BUDGET_ID, freeze, household, loaded, MAELLE, november, renderWith, START } from './test-utils';

jest.mock('expo-router', () => jest.requireActual('../../../test/router-mock'));
jest.mock('@/features/planning/api', () => ({ planningApi: { createMonth: jest.fn(), months: jest.fn(async () => ({ months: [], nextCursor: null })) } }));
jest.mock('@/features/budgets/api', () => ({ budgetsApi: { open: jest.fn(async () => undefined) } }));
jest.mock('./api', () => ({
  dashboardApi: { month: jest.fn(), trends: jest.fn(async () => { throw new Error('none'); }), markTransfer: jest.fn(), unmarkTransfer: jest.fn(), recap: jest.fn(), setRecap: jest.fn() },
}));

const home = (cache = loaded(november()), detail = household()) => renderWith(<BudgetHome />, cache, detail);

describe('Dashboard screen (US1)', () => {
  beforeEach(() => {
    freeze('2026-11-12T10:00:00Z');
    resetRouter({ budgetId: BUDGET_ID });
  });
  afterEach(() => {
    jest.useRealTimers();
    onlineManager.setOnline(true);
  });

  it('shows saved figures at once, in the "Us" view, with everyone’s what’s left', async () => {
    await home();
    expect(screen.queryByLabelText('Chargement…')).toBeNull();
    expect(screen.getByText('Novembre 2026')).toBeTruthy();
    expect(screen.getByText('Plan validé · 18 jours restants')).toBeTruthy();
    expect(screen.getByText('Vue du foyer')).toBeTruthy();
    expect(screen.getByText('1 050,00 €')).toBeTruthy();
    expect(screen.getByText('1 445,00 €')).toBeTruthy();
    // Household: 4 500 € of income (vouchers apart), 2 005 € planned, 1 632 € spent.
    expect(screen.getByLabelText('Revenus : 4 500,00 euros, voir le détail')).toBeTruthy();
    expect(screen.getByLabelText('Revenus non comptés : 100,00 euros, voir le détail')).toBeTruthy();
    expect(screen.getByLabelText('Prévu : 2 005,00 euros, voir le détail')).toBeTruthy();
    expect(screen.getByLabelText(/^Dépensé : 1 632,00 euros/)).toBeTruthy();
    expect(screen.getByLabelText('Reste estimé en fin de mois : 2 445,00 euros, voir le détail')).toBeTruthy();
    // Livret and Escalade.
    expect(screen.getByText('2 lignes non suivies')).toBeTruthy();
  });

  it('switches to a member and names the view', async () => {
    await home();
    await fireEvent.press(screen.getByRole('radio', { name: 'Maëlle' }));
    expect(screen.getByText('Vue de Maëlle')).toBeTruthy();
    expect(screen.getByText('1 050,00 €')).toBeTruthy();
    expect(screen.queryByText('1 445,00 €')).toBeNull();
    expect(screen.queryByLabelText(/^Revenus :/)).toBeNull();
    expect(screen.getByText('Enveloppes · foyer')).toBeTruthy();
  });

  it('shows a negative what’s left with an icon and a word', async () => {
    const poor = november({ incomes: [{ id: 'i1', label: null, membershipId: MAELLE, amount: 90000n, counts: true }] });
    await home(loaded(poor));
    expect(screen.getAllByLabelText('Dépassement').length).toBeGreaterThan(0);
    expect(screen.getByLabelText(/^Reste à vivre, Maëlle : moins 50,00 euros/)).toBeTruthy();
  });

  it('keeps the figures when a refresh fails, and says how old they are', async () => {
    (dashboardApi.month as jest.Mock).mockRejectedValue(new ApiError('NETWORK', 0));
    const client = await home();
    expect(screen.queryByText(/Dernière mise à jour/)).toBeNull();
    await act(async () => {
      await client.refetchQueries({ queryKey: dashboardKeys.month(BUDGET_ID, START) });
    });
    await waitFor(() => expect(screen.getByText(/Dernière mise à jour : /)).toBeTruthy());
    expect(screen.getByText('1 050,00 €')).toBeTruthy();
  });

  it('a first opening without connection explains itself and shows no amount', async () => {
    onlineManager.setOnline(false);
    await home([]);
    expect(screen.getByText('Rien à afficher sans connexion')).toBeTruthy();
    expect(screen.queryByText(/€/)).toBeNull();
  });

  it('hides the switch when one person contributes', async () => {
    const alone = november({ members: [{ membershipId: MAELLE, order: 0 }] });
    await home(loaded(alone));
    expect(screen.queryByRole('radio', { name: 'Nous' })).toBeNull();
  });

  it('keeps the missing income reminder and reaches everything else from the menu', async () => {
    await home(undefined, household({ myIncomeMissing: true }));
    expect(screen.getByRole('button', { name: 'Indiquer mes revenus' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Menu du budget' }));
    expect(router.push).toHaveBeenCalledWith(`/budgets/${BUDGET_ID}/menu?month=${START}`);
  });

  it('says when nothing was recorded yet, and keeps the plan visible', async () => {
    await home(loaded(november({ txns: [] })));
    expect(screen.getAllByText(/Touchez « \+ »/).length).toBeGreaterThan(0);
    expect(screen.getByLabelText('Prévu : 2 005,00 euros, voir le détail')).toBeTruthy();
  });
});
