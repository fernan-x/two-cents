import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import type { GoalsView } from '@two-cents/shared/contracts';
import { Alert } from 'react-native';

import EditGoal from '@/app/(app)/budgets/[budgetId]/goals/edit';
import GoalHistory from '@/app/(app)/budgets/[budgetId]/goals/history';
import Goals from '@/app/(app)/budgets/[budgetId]/goals/index';
import { BUDGET_ID, freeze, household, renderWith } from '@/features/dashboard/test-utils';
import { habitsKeys } from '@/features/habits/query-keys';
import { habitsEntry } from '@/features/habits/test-utils';

import { resetRouter, router } from '../../../test/router-mock';
import { goalsApi } from './api';
import { shiftMonth } from './target-month';

jest.mock('expo-router', () => jest.requireActual('../../../test/router-mock'));
jest.mock('@/features/planning/api', () => ({ planningApi: { categories: jest.fn(async () => ({ categories: [] })) } }));
jest.mock('@/features/habits/api', () => ({ habitsApi: { view: jest.fn(() => new Promise(() => undefined)) } }));
jest.mock('./api', () => ({ goalsApi: { list: jest.fn(), create: jest.fn(), update: jest.fn(), remove: jest.fn(), history: jest.fn() } }));

const view: GoalsView = {
  currency: 'EUR',
  goals: [
    { id: 'g1', name: 'Vacances', targetMinor: '200000', targetDate: '2027-07-31', startingMinor: '0', savedMinor: '50000', permille: 250, archived: false, version: 3, lineSeriesIds: ['s1'] },
    { id: 'g2', name: 'Vélo', targetMinor: '80000', targetDate: null, startingMinor: '0', savedMinor: '80000', permille: 1000, archived: true, version: 1, lineSeriesIds: [] },
  ],
  lines: [
    { seriesId: 's1', label: 'Livret A', goalId: 'g1', editable: true },
    { seriesId: 's2', label: 'PEL', goalId: null, editable: true },
    { seriesId: 's3', label: 'Livret de Fabien', goalId: null, editable: false },
  ],
};
const nbsp = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ');

describe('Savings goals (US5)', () => {
  beforeEach(() => {
    freeze('2026-11-28T10:00:00Z');
    resetRouter({ budgetId: BUDGET_ID });
    for (const fn of Object.values(goalsApi)) (fn as jest.Mock).mockReset().mockResolvedValue(view);
  });
  afterEach(() => jest.useRealTimers());
  const show = (screenUnderTest: React.ReactElement, data: GoalsView = view, detail = household()) =>
    renderWith(screenUnderTest, [[habitsKeys.goals(BUDGET_ID), data], habitsEntry()], detail);

  it('shows each jar with its figures in words, archived ones apart', async () => {
    await show(<Goals />);
    const row = screen.getByRole('button', { name: /^Vacances/ });
    expect(nbsp(row.props.accessibilityLabel)).toBe('Vacances, 25 %, 500,00 € sur 2 000,00 €, D’ici juillet 2027');
    expect(screen.getByText('Archivés')).toBeTruthy();
    await fireEvent.press(row);
    expect(router.push).toHaveBeenCalledWith(`/budgets/${BUDGET_ID}/goals/edit?goalId=g1`);
  });

  it('creates a goal with its line and date', async () => {
    await show(<EditGoal />);
    const save = () => screen.getByRole('button', { name: 'Enregistrer' });
    expect(save().props.accessibilityState.disabled).toBe(true);
    await fireEvent.changeText(screen.getByLabelText('Nom'), 'Travaux');
    await fireEvent.changeText(screen.getByLabelText('Montant visé'), '1 500,50');
    await fireEvent(screen.getByLabelText('Avec une échéance'), 'valueChange', true);
    await fireEvent.press(screen.getByRole('button', { name: 'Plus tard' }));
    expect(screen.getByLabelText('Livret A').props.disabled).toBe(true);
    expect(screen.getByText('Déjà liée à Vacances')).toBeTruthy();
    expect(screen.getByLabelText('Livret de Fabien').props.disabled).toBe(true);
    await fireEvent(screen.getByLabelText('PEL'), 'valueChange', true);
    await fireEvent.press(save());
    await waitFor(() => expect(router.back).toHaveBeenCalled());
    expect(goalsApi.create).toHaveBeenCalledWith(BUDGET_ID, {
      name: 'Travaux',
      targetMinor: '150050',
      targetDate: '2027-12-31',
      startingMinor: '0',
      lineSeriesIds: ['s2'],
    });
  });

  it('changes only what changed, and asks before deleting', async () => {
    resetRouter({ budgetId: BUDGET_ID, goalId: 'g1' });
    await show(<EditGoal />);
    await fireEvent.changeText(screen.getByLabelText('Nom'), 'Ski');
    await fireEvent.press(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(goalsApi.update).toHaveBeenCalled());
    expect(goalsApi.update).toHaveBeenCalledWith(BUDGET_ID, 'g1', {
      name: 'Ski',
      targetMinor: '200000',
      targetDate: '2027-07-31',
      startingMinor: '0',
      expectedVersion: 3,
    });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await fireEvent.press(screen.getByRole('button', { name: 'Supprimer l’objectif' }));
    expect(alert).toHaveBeenCalledWith('Supprimer Vacances ?', 'Les lignes et les transactions sont gardées.', expect.anything());
    expect(goalsApi.remove).not.toHaveBeenCalled();
    alert.mockRestore();
  });

  it('says who changed what', async () => {
    (goalsApi.history as jest.Mock).mockResolvedValue({
      changes: [
        {
          id: 'c1', goalName: 'Vacances', actorMembershipId: 'fabien', action: 'updated', createdAt: '2026-11-20T10:00:00.000Z',
          changes: [{ field: 'targetMinor', old: '100000', new: '200000' }, { field: 'line', old: null, new: 'Livret A' }],
        },
      ],
    });
    await show(<GoalHistory />);
    await waitFor(() => expect(screen.getByText(/a modifié Vacances/)).toBeTruthy());
    expect(nbsp(screen.getByText(/^Montant visé/).props.children)).toBe('Montant visé : 1 000,00 € → 2 000,00 €');
    expect(screen.getByText('Ligne liée : Livret A')).toBeTruthy();
  });

  it('steps through months to their last day', () => {
    expect(shiftMonth('2027-01-31', 1)).toBe('2027-02-28');
    expect(shiftMonth('2027-01-31', -1)).toBe('2026-12-31');
  });
});
