import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';

import LineScreen from '@/app/(app)/budgets/[budgetId]/months/[monthStart]/line';
import { BUDGET_ID, freeze, loaded, november, renderWith } from '@/features/dashboard/test-utils';

import { resetRouter } from '../../../test/router-mock';
import { goalsApi } from './api';

jest.mock('expo-router', () => jest.requireActual('../../../test/router-mock'));
jest.mock('@/features/planning/api', () => ({ planningApi: { month: jest.fn(async () => ({ notModified: true })), categories: jest.fn(async () => ({ categories: [] })) } }));
jest.mock('./api', () => ({ goalsApi: { list: jest.fn() } }));

const input = november();
const savings = input.lines.find((l) => l.kind === 'savings' && l.ownerMembershipId !== 'fabien')!;

/** Deleting a linked line empties its part of the jar: said before confirming (US5 edge case). */
describe('Deleting a savings line', () => {
  beforeEach(() => {
    freeze('2026-11-28T10:00:00Z');
    resetRouter({ budgetId: BUDGET_ID, monthStart: '2026-11-01', lineId: savings.id });
  });
  afterEach(() => jest.useRealTimers());

  it.each([
    ['Vacances', /l’objectif Vacances sortira du bocal/],
    [null, /^(?!.*bocal)/s],
  ])('linked to %s', async (goal, expected) => {
    (goalsApi.list as jest.Mock).mockResolvedValue({
      currency: 'EUR',
      goals: [{ id: 'g1', name: 'Vacances' }],
      lines: [{ seriesId: savings.seriesId, label: savings.label, goalId: goal && 'g1', editable: true }],
    });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await renderWith(<LineScreen />, loaded(input));
    await fireEvent.press(screen.getByRole('button', { name: /^Supprimer/ }));
    await waitFor(() => expect(alert).toHaveBeenCalled());
    expect(alert.mock.calls[0][1]).toMatch(expected);
    alert.mockRestore();
  });
});
