import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { HabitsView } from '@two-cents/shared/contracts';
import type { RouteObject } from 'react-router';
import type { Mock } from 'vitest';

import { budgetDetail } from '@/features/budgets/test-utils';
import { BUDGET_ID, freeze, household, loaded, november, renderAt } from '@/features/dashboard/test-utils';
import { habitsApi } from '@/features/habits/api';
import { habitsEntry, habitsView } from '@/features/habits/test-utils';
import BudgetHome from '@/routes/budgets/$budgetId/index';
import { storage } from '@/storage/db';
import { outbox } from '@/storage/outbox';

import { violations } from '../../../test/axe';

vi.mock('@/features/planning/api', () => ({ planningApi: { months: vi.fn(async () => ({ months: [], nextCursor: null })) } }));
vi.mock('@/features/budgets/api', () => ({ budgetsApi: { open: vi.fn(async () => undefined) } }));
vi.mock('@/features/goals/api', () => ({ goalsApi: { list: vi.fn(() => new Promise(() => undefined)) } }));
vi.mock('@/features/dashboard/api', () => ({
  dashboardApi: { month: vi.fn(async () => ({ notModified: true })), trends: vi.fn(async () => Promise.reject(new Error('none'))) },
}));
vi.mock('@/features/habits/api', () => ({ habitsApi: { view: vi.fn(), markSeen: vi.fn() } }));

const HOME = `/budgets/${BUDGET_ID}`;
const routes: RouteObject[] = [
  { path: '/budgets/:budgetId', Component: BudgetHome },
  { path: '*', element: null },
];
const TODAY = '2026-11-28';
const input = november({ today: TODAY });
/** The same month with Courses inside its plan. */
const calmInput = november({ today: TODAY, lines: input.lines.map((l) => (l.isEnvelope ? { ...l, planned: l.planned * 3n } : l)) });
const record: HabitsView['celebrations'][number] = { key: 'streak:2026-11-17', type: 'streak', days: 12 };
const markSeen = habitsApi.markSeen as Mock;
const home = (over: Partial<HabitsView> = {}, month = input, detail = household()) => renderAt(routes, HOME, [...loaded(month), habitsEntry(over)], detail);
const button = (name: string | RegExp) => screen.queryByRole('button', { name });
const link = (name: string | RegExp) => screen.queryByRole('link', { name });

beforeEach(async () => {
  freeze(`${TODAY}T10:00:00Z`);
  (habitsApi.view as Mock).mockReset().mockReturnValue(new Promise(() => undefined));
  markSeen.mockReset().mockResolvedValue(undefined);
  outbox.setUser('me');
  await outbox.refresh();
});
afterEach(async () => {
  vi.useRealTimers();
  await act(async () => {
    onlineManager.setOnline(true);
    await (await storage()).outbox.clear();
    await outbox.refresh();
  });
});

describe('The dog on the dashboard (spec 006 US3)', () => {
  it('looks at an envelope over plan, and opens it', async () => {
    await home();
    expect(screen.getByText('Neige vous regarde : voyons ça ensemble.')).toBeInTheDocument();
    // 12 days in a row: the third coat of five.
    expect(screen.getByTestId('dog-puppy_eyes-3')).toBeInTheDocument();
    expect(link('Voir Courses')).toHaveAttribute('href', `${HOME}/months/2026-11-01/envelope/Courses`);
    expect(await violations()).toEqual([]);
  });

  it('does not react to a private envelope (FR-048)', async () => {
    await home({}, november({ today: TODAY, lines: input.lines.map((l) => (l.isEnvelope ? { ...l, isPrivate: true, group: 'personal', ownerMembershipId: 'maelle' } : l)) }));
    expect(screen.queryByText(/voyons ça ensemble/)).toBeNull();
  });

  it('wakes up to quick add', async () => {
    await home({ lastCheckIn: '2026-11-20', streak: { current: 0, best: 20, checkedInToday: false, passUsedOn: null } });
    expect(screen.getByText('Neige dort sur le canapé.')).toBeInTheDocument();
    expect(link('Réveiller Neige et noter une dépense')).toHaveAttribute('href', `${HOME}?add=1`);
  });

  it('is brushed to confirm "nothing spent", once, offline included', async () => {
    onlineManager.setOnline(false);
    await home({}, calmInput);
    expect(screen.getByText('Neige est tout sourire.')).toBeInTheDocument();
    await userEvent.click(button('Rien dépensé aujourd’hui : brosser Neige')!);
    expect(await screen.findByText('13 jours de suite, ensemble')).toBeInTheDocument();
    expect(outbox.get()).toHaveLength(1);
    // Already checked in: only the reaction.
    await userEvent.click(button('Brosser Neige')!);
    expect(screen.getByText('Un coup de brosse, et c’est tout doux.')).toBeInTheDocument();
    expect(outbox.get()).toHaveLength(1);
  });

  it('is brushed by sliding over its coat, which does not open anything', async () => {
    const { router } = await home();
    const dog = screen.getByTestId('mascot-tap');
    fireEvent(dog, new MouseEvent('pointerdown', { bubbles: true, clientX: 10, clientY: 10 }));
    fireEvent(dog, new MouseEvent('pointerup', { bubbles: true, clientX: 100, clientY: 20 }));
    fireEvent.click(dog);
    await waitFor(() => expect(outbox.get()).toHaveLength(1));
    expect(router.state.location.pathname).toBe(HOME);
    fireEvent.click(dog);
    await waitFor(() => expect(router.state.location.pathname).toContain('/envelope/'));
  });

  it('celebrates everything at once for 3 seconds, then never again', async () => {
    await home({ celebrations: [record, { key: 'goal:g:50', type: 'goal', goalName: 'Vacances', percent: 50 }] });
    expect(screen.getByText('Neige fait la fête !')).toBeInTheDocument();
    expect(screen.getByText('12 jours de suite : nouveau record ensemble !')).toBeInTheDocument();
    expect(screen.getByText('Vacances : 50 % atteints !')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('Neige fait la fête !')).toBeNull(), { timeout: 3_500 });
    expect(markSeen.mock.calls).toEqual([[BUDGET_ID, ['streak:2026-11-17', 'goal:g:50']]]);
  });

  it('ends a celebration with a click', async () => {
    await home({ celebrations: [record] });
    await userEvent.click(button('Continuer')!);
    expect(screen.queryByText('Neige fait la fête !')).toBeNull();
    expect(markSeen).toHaveBeenCalledTimes(1);
  });

  it('is gone for someone who turned it off, who keeps the plain button', async () => {
    await home({ preferences: { ...habitsView().preferences, mascot: false }, celebrations: [record] });
    expect(screen.queryByText(/Neige/)).toBeNull();
    expect(screen.queryByTestId(/^dog-/)).toBeNull();
    expect(button('Rien dépensé aujourd’hui')).toBeInTheDocument();
    expect(markSeen).not.toHaveBeenCalled();
  });

  it('shows a Viewer the dog without anything to change', async () => {
    await home({ mascot: { name: null, collar: 'red' }, lastCheckIn: '2026-11-20' }, input, { ...budgetDetail('viewer'), members: household().members });
    expect(screen.getByText('Votre samoyède dort sur le canapé.')).toBeInTheDocument();
    expect(button(/[Bb]rosser/)).toBeNull();
    expect(link(/Réveiller|nom/)).toBeNull();
  });
});
