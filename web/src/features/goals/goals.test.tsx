import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { GoalsView } from '@two-cents/shared/contracts';
import type { Mock } from 'vitest';

import { ApiError } from '@/auth/api-client';
import { budgetDetail } from '@/features/budgets/test-utils';
import { BUDGET_ID, freeze, household, renderAt } from '@/features/dashboard/test-utils';
import { habitsKeys } from '@/features/habits/query-keys';
import { habitsEntry } from '@/features/habits/test-utils';
import EditGoal from '@/routes/budgets/$budgetId/goals/edit';
import GoalHistory from '@/routes/budgets/$budgetId/goals/history';
import Goals from '@/routes/budgets/$budgetId/goals/index';

import { violations } from '../../../test/axe';
import { goalsApi } from './api';
import { shiftMonth } from './target-month';

vi.mock('@/features/habits/api', () => ({ habitsApi: { view: vi.fn(() => new Promise(() => undefined)) } }));
vi.mock('./api', () => ({ goalsApi: { list: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn(), history: vi.fn() } }));
const api = goalsApi as unknown as Record<keyof typeof goalsApi, Mock>;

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
const ROOT = `/budgets/${BUDGET_ID}/goals`;
const routes = [
  { path: '/budgets/:budgetId/goals', Component: Goals, children: [{ path: 'edit', Component: EditGoal }] },
  { path: '/budgets/:budgetId/goals/history', Component: GoalHistory },
];
const show = (address = ROOT, data: GoalsView = view, detail = household()) => renderAt(routes, address, [[habitsKeys.goals(BUDGET_ID), data], habitsEntry()], detail);
const button = (name: string) => screen.getByRole('button', { name });

describe('Savings goals (spec 006 US5)', () => {
  beforeEach(() => {
    freeze('2026-11-28T10:00:00Z');
    for (const fn of Object.values(api)) fn.mockReset().mockResolvedValue(view);
  });
  afterEach(() => void vi.useRealTimers());

  it('shows each jar with its figures in words, archived ones apart', async () => {
    const { router } = await show();
    const row = screen.getByRole('link', { name: /^Vacances/ });
    expect(row).toHaveTextContent('Vacances500,00 € sur 2 000,00 €D’ici juillet 202725 %');
    expect(screen.getByRole('heading', { name: 'Archivés' })).toBeInTheDocument();
    expect(await violations()).toEqual([]);
    await userEvent.click(row);
    expect(router.state.location.search).toBe('?goalId=g1');
    expect(screen.getByRole('dialog', { name: 'Modifier l’objectif' })).toBeInTheDocument();
    expect(await violations()).toEqual([]);
  });

  it('creates a goal with its line and date', async () => {
    const { router } = await show(`${ROOT}/edit`);
    expect(button('Enregistrer')).toBeDisabled();
    await userEvent.type(screen.getByLabelText('Nom'), 'Travaux');
    await userEvent.type(screen.getByLabelText('Montant visé'), '1 500,50');
    await userEvent.click(screen.getByRole('switch', { name: 'Avec une échéance' }));
    await userEvent.click(button('Plus tard'));
    expect(screen.getByRole('switch', { name: /^Livret A/ })).toBeDisabled();
    expect(screen.getByText('Déjà liée à Vacances')).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: /^Livret de Fabien/ })).toBeDisabled();
    await userEvent.click(screen.getByRole('switch', { name: 'PEL' }));
    await userEvent.click(button('Enregistrer'));
    await waitFor(() => expect(router.state.location.pathname).toBe(ROOT));
    expect(api.create).toHaveBeenCalledWith(BUDGET_ID, { name: 'Travaux', targetMinor: '150050', targetDate: '2027-12-31', startingMinor: '0', lineSeriesIds: ['s2'] });
  });

  it('changes only what changed, and asks before deleting', async () => {
    api.update.mockRejectedValue(new ApiError('STALE_STATE', 409));
    await show(`${ROOT}/edit?goalId=g1`);
    await userEvent.clear(screen.getByLabelText('Nom'));
    await userEvent.type(screen.getByLabelText('Nom'), 'Ski');
    await userEvent.click(button('Enregistrer'));
    await screen.findByText(/^Cet objectif vient d’être modifié/);
    expect(api.update).toHaveBeenCalledWith(BUDGET_ID, 'g1', { name: 'Ski', targetMinor: '200000', targetDate: '2027-07-31', startingMinor: '0', expectedVersion: 3 });
    await userEvent.click(button('Supprimer l’objectif'));
    const dialog = await screen.findByRole('alertdialog', { name: 'Supprimer Vacances ?' });
    expect(within(dialog).getByText('Les lignes et les transactions sont gardées.')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Annuler' }));
    expect(api.remove).not.toHaveBeenCalled();
  });

  it('keeps what is typed when the goal changes or goes meanwhile', async () => {
    const { client } = await show(`${ROOT}/edit?goalId=g1`);
    await userEvent.type(screen.getByLabelText('Nom'), ' été');
    client.setQueryData(habitsKeys.goals(BUDGET_ID), { ...view, goals: [] });
    await waitFor(() => expect(screen.queryByRole('link', { name: /^Vacances/ })).toBeNull());
    expect(screen.getByLabelText('Nom')).toHaveValue('Vacances été');
  });

  it('says so when a goal no longer exists', async () => {
    await show(`${ROOT}/edit?goalId=nope`);
    expect(screen.getByText('Cet objectif n’existe plus.')).toBeInTheDocument();
  });

  it('is only read by a Viewer', async () => {
    const { router } = await show(`${ROOT}/edit?goalId=g1`, view, { ...budgetDetail('viewer'), members: household().members });
    await waitFor(() => expect(router.state.location.pathname).toBe(ROOT));
    expect(screen.getByText('Vacances')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^Vacances|Nouvel objectif/ })).toBeNull();
  });

  it('says who changed what', async () => {
    api.history.mockResolvedValue({
      changes: [
        {
          id: 'c1', goalName: 'Vacances', actorMembershipId: 'fabien', action: 'updated', createdAt: '2026-11-20T10:00:00.000Z',
          changes: [{ field: 'targetMinor', old: '100000', new: '200000' }, { field: 'line', old: null, new: 'Livret A' }],
        },
      ],
    });
    await show(`${ROOT}/history`);
    expect(await screen.findByText('Fabien a modifié Vacances')).toBeInTheDocument();
    expect(screen.getByText('Montant visé : 1 000,00 € → 2 000,00 €')).toBeInTheDocument();
    expect(screen.getByText('Ligne liée : Livret A')).toBeInTheDocument();
  });

  it('steps through months to their last day', () => {
    expect(shiftMonth('2027-01-31', 1)).toBe('2027-02-28');
    expect(shiftMonth('2027-01-31', -1)).toBe('2026-12-31');
  });
});
