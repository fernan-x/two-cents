import { onlineManager } from '@tanstack/react-query';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { HabitsView } from '@two-cents/shared/contracts';
import type { RouteObject } from 'react-router';
import type { Mock } from 'vitest';

import { budgetDetail } from '@/features/budgets/test-utils';
import { BUDGET_ID, freeze, household, loaded, november, renderAt } from '@/features/dashboard/test-utils';
import { applySent, recordChange } from '@/features/tracking/mutations';
import BudgetHome from '@/routes/budgets/$budgetId/index';
import { storage } from '@/storage/db';
import { outbox } from '@/storage/outbox';

import { habitsApi } from './api';
import { habitsKeys } from './query-keys';
import { habitsEntry, habitsView } from './test-utils';

vi.mock('@/features/planning/api', () => ({ planningApi: { months: vi.fn(async () => ({ months: [], nextCursor: null })) } }));
vi.mock('@/features/budgets/api', () => ({ budgetsApi: { open: vi.fn(async () => undefined) } }));
vi.mock('@/features/goals/api', () => ({ goalsApi: { list: vi.fn(() => new Promise(() => undefined)) } }));
vi.mock('@/features/dashboard/api', () => ({
  dashboardApi: { month: vi.fn(async () => ({ notModified: true })), trends: vi.fn(async () => Promise.reject(new Error('none'))) },
}));
vi.mock('./api', () => ({ habitsApi: { view: vi.fn() } }));

const HOME = `/budgets/${BUDGET_ID}`;
const routes: RouteObject[] = [
  { path: '/budgets/:budgetId', Component: BudgetHome },
  { path: '*', element: null },
];
const TODAY = '2026-11-28';
const quiet = { ...habitsView().preferences, mascot: false };
const home = (over: Partial<HabitsView> = {}, detail = household()) => renderAt(routes, HOME, [...loaded(november({ today: TODAY })), habitsEntry({ preferences: quiet, ...over })], detail);
const nothing = () => screen.queryByRole('button', { name: 'Rien dépensé aujourd’hui' });

beforeEach(async () => {
  freeze(`${TODAY}T10:00:00Z`);
  (habitsApi.view as Mock).mockReset().mockReturnValue(new Promise(() => undefined));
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

describe('Streak on the dashboard (spec 006 US1)', () => {
  it('shows the streak, the record and the free pass in words', async () => {
    await home({ streak: { current: 12, best: 20, checkedInToday: true, passUsedOn: '2026-11-25' } });
    expect(screen.getByText('12 jours de suite, ensemble')).toBeInTheDocument();
    expect(screen.getByText('Record : 20 jours')).toBeInTheDocument();
    expect(screen.getByText(/Jour de pause utilisé cette semaine/)).toBeInTheDocument();
    expect(screen.getByText('C’est noté pour aujourd’hui.')).toBeInTheDocument();
    expect(nothing()).toBeNull();
  });

  it('confirms "nothing spent" at once, offline included, and only once', async () => {
    onlineManager.setOnline(false);
    const { client } = await home();
    await userEvent.click(nothing()!);
    expect(await screen.findByText('13 jours de suite, ensemble')).toBeInTheDocument();
    expect(nothing()).toBeNull();
    expect(outbox.get()).toMatchObject([{ kind: 'nothingSpent', payload: { budgetId: BUDGET_ID, day: TODAY } }]);
    // The server's answer takes its place without counting the day twice.
    await act(() => applySent(client, { type: 'habits', budgetId: BUDGET_ID, view: habitsView({ preferences: quiet, streak: { current: 13, best: 20, checkedInToday: true, passUsedOn: null } }) }));
    expect(screen.getByText('13 jours de suite, ensemble')).toBeInTheDocument();
  });

  it('a transaction recorded today counts at once, one of another day does not', async () => {
    await home();
    const add = (txnId: string, date: string) =>
      recordChange('create', { budgetId: BUDGET_ID, monthStart: '2026-11-01', txnId, currency: 'EUR', body: { date, amountMinor: '100', label: 'Pain', payer: { kind: 'joint' }, parts: [], origin: 'quick_add' } });
    await act(async () => void (await add('t8', '2026-11-20')));
    expect(screen.getByText('12 jours de suite, ensemble')).toBeInTheDocument();
    await act(async () => void (await add('t9', TODAY)));
    expect(await screen.findByText('13 jours de suite, ensemble')).toBeInTheDocument();
  });

  it('asks again when a new day began since the figures were saved', async () => {
    await home({ today: '2026-11-27', streak: { current: 12, best: 20, checkedInToday: true, passUsedOn: null } });
    expect(nothing()).toBeInTheDocument();
  });

  it('offers to correct a day left empty by a deletion', async () => {
    await home({ correctableDay: '2026-11-26' });
    await userEvent.click(screen.getByRole('button', { name: /^Rien dépensé le 26 nov/ }));
    await waitFor(() => expect(outbox.get()).toMatchObject([{ payload: { day: '2026-11-26' } }]));
    expect(screen.queryByRole('button', { name: /^Rien dépensé le/ })).toBeNull();
    expect(screen.getByText('12 jours de suite, ensemble')).toBeInTheDocument();
  });

  it('is only read by a Viewer, and hidden for who turned it off', async () => {
    await home({}, { ...budgetDetail('viewer'), members: household().members });
    expect(screen.getByText('12 jours de suite, ensemble')).toBeInTheDocument();
    expect(nothing()).toBeNull();
  });

  it('is hidden for who turned it off', async () => {
    await home({ preferences: { ...quiet, streak: false } });
    expect(screen.queryByText(/jours de suite/)).toBeNull();
  });

  it('never blocks the dashboard when it cannot load', async () => {
    const { client } = await home();
    act(() => client.removeQueries({ queryKey: habitsKeys.view(BUDGET_ID) }));
    expect(screen.getByText('1 050,00 €')).toBeInTheDocument();
  });

  it('invites to the review', async () => {
    await home({ review: { monthStart: '2026-11-01', monthEnd: '2026-11-30' } });
    expect(screen.getByRole('link', { name: 'Faire le bilan de Novembre 2026' })).toHaveAttribute('href', `${HOME}/months/2026-11-01/review`);
  });

  it('shows the badge of a reviewed month', async () => {
    await renderAt(routes, `${HOME}?month=2026-11-01`, [...loaded(november({ status: 'closed' })), habitsEntry({ reviewedMonths: ['2026-11-01'] })]);
    expect(screen.getByText('Badge du bilan')).toBeInTheDocument();
  });
});
