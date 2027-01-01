import { onlineManager } from '@tanstack/react-query';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import type { HabitsView } from '@two-cents/shared/contracts';
import { AppState } from 'react-native';

import BudgetHome from '@/app/(app)/budgets/[budgetId]/index';
import { budgetDetail } from '@/features/budgets/test-utils';
import { BUDGET_ID, freeze, household, loaded, november, renderWith } from '@/features/dashboard/test-utils';
import { habitsApi } from '@/features/habits/api';
import { habitsEntry, habitsView } from '@/features/habits/test-utils';
import { registerTrackingMutations, trackingMutations } from '@/features/tracking/mutations';

import { resetRouter, router } from '../../../test/router-mock';

jest.mock('expo-router', () => jest.requireActual('../../../test/router-mock'));
jest.mock('@/features/planning/api', () => ({ planningApi: { months: jest.fn(async () => ({ months: [], nextCursor: null })) } }));
jest.mock('@/features/budgets/api', () => ({ budgetsApi: { open: jest.fn(async () => undefined) } }));
jest.mock('@/features/tracking/api', () => ({ trackingApi: {} }));
jest.mock('@/features/goals/api', () => ({ goalsApi: { list: jest.fn(() => new Promise(() => undefined)) } }));
jest.mock('@/features/dashboard/api', () => ({
  dashboardApi: { month: jest.fn(), trends: jest.fn(async () => { throw new Error('none'); }) },
}));
jest.mock('@/features/habits/api', () => ({ habitsApi: { view: jest.fn(), confirmDay: jest.fn(), markSeen: jest.fn() } }));

const TODAY = '2026-11-28';
const input = november({ today: TODAY });
/** The same month with Courses inside its plan. */
const calmInput = november({ today: TODAY, lines: input.lines.map((l) => (l.isEnvelope ? { ...l, planned: l.planned * 3n } : l)) });

describe('The dog on the dashboard (US3)', () => {
  beforeEach(() => {
    freeze(`${TODAY}T10:00:00Z`);
    AppState.currentState = 'active';
    resetRouter({ budgetId: BUDGET_ID }, true);
    (habitsApi.view as jest.Mock).mockReset().mockReturnValue(new Promise(() => undefined));
    (habitsApi.markSeen as jest.Mock).mockReset().mockResolvedValue(undefined);
  });
  afterEach(() => {
    jest.useRealTimers();
    onlineManager.setOnline(true);
  });
  const home = async (over: Partial<HabitsView> = {}, month = input, detail = household()) => {
    const client = await renderWith(<BudgetHome />, [...loaded(month), habitsEntry(over)], detail);
    registerTrackingMutations(client);
    return client;
  };
  const button = (name: string | RegExp) => screen.queryByRole('button', { name });

  it('looks at an envelope over plan, and opens it', async () => {
    await home();
    expect(screen.getByText('Neige vous regarde : voyons ça ensemble.')).toBeTruthy();
    // 12 days in a row: the third coat of five.
    expect(screen.getByTestId('dog-puppy_eyes-3', { includeHiddenElements: true })).toBeTruthy();
    await fireEvent.press(button(/^Voir /)!);
    expect(router.push).toHaveBeenCalledWith(expect.stringMatching(/\/months\/2026-11-01\/envelope\//));
  });

  it('does not react to a private envelope (FR-048)', async () => {
    const hidden = november({ today: TODAY, lines: input.lines.map((l) => (l.isEnvelope ? { ...l, isPrivate: true, group: 'personal', ownerMembershipId: 'maelle' } : l)) });
    await home({}, hidden);
    expect(screen.queryByText(/voyons ça ensemble/)).toBeNull();
  });

  it('smiles when all is well', async () => {
    await home({}, calmInput);
    expect(screen.getByText('Neige est tout sourire.')).toBeTruthy();
  });

  it('wakes up to quick add', async () => {
    await home({ lastCheckIn: '2026-11-20', streak: { current: 0, best: 20, checkedInToday: false, passUsedOn: null } });
    expect(screen.getByText('Neige dort sur le canapé.')).toBeTruthy();
    await fireEvent.press(button('Réveiller Neige et noter une dépense')!);
    expect(router.push).toHaveBeenCalledWith(`/budgets/${BUDGET_ID}/transactions/new`);
  });

  it('is brushed to confirm "nothing spent", once, offline included', async () => {
    onlineManager.setOnline(false);
    const client = await home({}, calmInput);
    await fireEvent.press(button('Rien dépensé aujourd’hui : brosser Neige')!);
    await waitFor(() => expect(screen.getByText('13 jours de suite, ensemble')).toBeTruthy());
    expect(trackingMutations(client).pending).toHaveLength(1);
    // Already checked in: only the reaction.
    await fireEvent.press(button('Brosser Neige')!);
    expect(screen.getByText('Un coup de brosse, et c’est tout doux.')).toBeTruthy();
    expect(trackingMutations(client).pending).toHaveLength(1);
  });

  it('celebrates everything at once for 3 seconds, then never again', async () => {
    const celebrations: HabitsView['celebrations'] = [
      { key: 'streak:2026-11-17', type: 'streak', days: 12 },
      { key: 'goal:g:50', type: 'goal', goalName: 'Vacances', percent: 50 },
    ];
    await home({ celebrations });
    expect(screen.getByText('Neige fait la fête !')).toBeTruthy();
    expect(screen.getByText('12 jours de suite : nouveau record ensemble !')).toBeTruthy();
    expect(screen.getByText('Vacances : 50 % atteints !')).toBeTruthy();
    await waitFor(() => expect(screen.queryByText('Neige fait la fête !')).toBeNull(), { timeout: 3_500 });
    expect(habitsApi.markSeen).toHaveBeenCalledTimes(1);
    expect(habitsApi.markSeen).toHaveBeenCalledWith(BUDGET_ID, ['streak:2026-11-17', 'goal:g:50']);
  });

  it('ends a celebration with a tap', async () => {
    await home({ celebrations: [{ key: 'streak:2026-11-17', type: 'streak', days: 12 }] });
    await fireEvent.press(button('Continuer')!);
    expect(screen.queryByText('Neige fait la fête !')).toBeNull();
    expect(habitsApi.markSeen).toHaveBeenCalledTimes(1);
  });

  it('is gone for someone who turned it off, who keeps the plain button', async () => {
    await home({
      preferences: { ...habitsView().preferences, mascot: false },
      celebrations: [{ key: 'streak:2026-11-17', type: 'streak', days: 12 }],
    });
    expect(screen.queryByText(/Neige/)).toBeNull();
    expect(screen.queryByTestId(/^dog-/, { includeHiddenElements: true })).toBeNull();
    expect(button('Rien dépensé aujourd’hui')).toBeTruthy();
    expect(habitsApi.markSeen).not.toHaveBeenCalled();
  });

  it('shows a Viewer the dog without anything to change', async () => {
    const viewer = { ...budgetDetail('viewer'), members: household().members };
    await home({ mascot: { name: null, collar: 'red' }, lastCheckIn: '2026-11-20' }, input, viewer);
    expect(screen.getByText('Votre samoyède dort sur le canapé.')).toBeTruthy();
    expect(button(/[Bb]rosser|Réveiller|nom/)).toBeNull();
  });
});
