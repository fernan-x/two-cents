import { fireEvent, screen } from '@testing-library/react-native';

import BudgetHome from '@/app/(app)/budgets/[budgetId]/index';

import { resetRouter, router } from '../../../test/router-mock';
import { BUDGET_ID, freeze, loaded, november, renderWith, START } from './test-utils';

jest.mock('expo-router', () => jest.requireActual('../../../test/router-mock'));
jest.mock('@/features/planning/api', () => ({ planningApi: { createMonth: jest.fn(), months: jest.fn(async () => ({ months: [], nextCursor: null })) } }));
jest.mock('@/features/budgets/api', () => ({ budgetsApi: { open: jest.fn(async () => undefined) } }));
jest.mock('./api', () => ({
  dashboardApi: { month: jest.fn(), trends: jest.fn(async () => { throw new Error('none'); }), markTransfer: jest.fn(), unmarkTransfer: jest.fn(), recap: jest.fn(), setRecap: jest.fn() },
}));

describe('Analysis (US6)', () => {
  beforeEach(() => {
    freeze('2026-11-12T10:00:00Z');
    resetRouter({ budgetId: BUDGET_ID });
  });
  afterEach(() => jest.useRealTimers());

  it('compares groups and categories, with the same values in text and for screen readers', async () => {
    await renderWith(<BudgetHome />, loaded(november()));
    expect(screen.getByLabelText('Communes récurrentes, prévu : 1 900,00 euros, voir le détail')).toBeTruthy();
    expect(screen.getByLabelText('Communes récurrentes, réel : 1 590,00 euros, voir le détail')).toBeTruthy();
    expect(screen.getByLabelText('Alimentation, réel : 420,00 euros, voir le détail')).toBeTruthy();
    expect(screen.getByLabelText('Sans catégorie, prévu : 255,00 euros, voir le détail')).toBeTruthy();
    expect(screen.getByLabelText('Non affectée, réel : 30,00 euros, voir le détail')).toBeTruthy();
    expect(screen.getByLabelText('Privé, réel : 12,00 euros, voir le détail')).toBeTruthy();
  });

  it('gives the unplanned share and its largest items', async () => {
    await renderWith(<BudgetHome />, loaded(november()));
    expect(screen.getByText('1,8 % des dépenses étaient imprévues')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /^Restaurant, 30,00/ })).toHaveLength(2); // unplanned and recent
  });

  it('shows savings per member without any goal, and what is not tracked', async () => {
    await renderWith(<BudgetHome />, loaded(november()));
    expect(screen.getByText('0 % pour l’instant, 6,7 % prévu')).toBeTruthy();
    expect(screen.getByLabelText('Épargne prévue, Maëlle : 150,00 euros, voir le détail')).toBeTruthy();
    expect(screen.getByText('1 ligne d’épargne non suivie')).toBeTruthy();
    expect(screen.queryByText(/objectif/i)).toBeNull();
  });

  it('a member’s view keeps their savings and transactions, and names household sections', async () => {
    await renderWith(<BudgetHome />, loaded(november()));
    await fireEvent.press(screen.getByRole('radio', { name: 'Fabien' }));
    expect(screen.getByLabelText('Épargne prévue, Fabien : 150,00 euros, voir le détail')).toBeTruthy();
    expect(screen.queryByLabelText(/^Épargne prévue, Maëlle/)).toBeNull();
    expect(screen.getByText('Prévu et réel par groupe · foyer')).toBeTruthy();
    expect(screen.getByText('Prévu et imprévu · foyer')).toBeTruthy();
    expect(screen.getByText('Dernières dépenses')).toBeTruthy();
  });

  it('opens a transaction and the whole list', async () => {
    await renderWith(<BudgetHome />, loaded(november()));
    await fireEvent.press(screen.getByRole('button', { name: /^Leclerc, 420,00/ }));
    expect(router.push).toHaveBeenLastCalledWith(`/budgets/${BUDGET_ID}/transactions/Leclerc?monthStart=${START}`);
    await fireEvent.press(screen.getByRole('button', { name: 'Tout voir' }));
    expect(router.push).toHaveBeenLastCalledWith(`/budgets/${BUDGET_ID}/months/${START}/transactions`);
  });

  it('explains empty sections', async () => {
    const input = november();
    await renderWith(<BudgetHome />, loaded({ ...input, lines: input.lines.filter((l) => l.kind !== 'savings'), txns: input.txns.filter((t) => t.isPlanned) }));
    expect(screen.getByText(/Aucun imprévu/)).toBeTruthy();
    expect(screen.getByText(/Aucune épargne prévue/)).toBeTruthy();
  });
});
