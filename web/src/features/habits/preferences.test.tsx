import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Mock } from 'vitest';

import { dashboardApi } from '@/features/dashboard/api';
import { dashboardKeys } from '@/features/dashboard/query-keys';
import { RecapSetting } from '@/features/dashboard/recap-setting';
import { BUDGET_ID, renderAt } from '@/features/dashboard/test-utils';
import { enableNotifications, NotificationsRefused } from '@/features/notifications/browser';

import { habitsApi } from './api';
import { HabitSettings } from './habit-settings';
import { habitsEntry, habitsView } from './test-utils';

vi.mock('@/features/dashboard/api', () => ({ dashboardApi: { recap: vi.fn(), setRecap: vi.fn() } }));
vi.mock('@/features/notifications/browser', async (original) => ({ ...(await original<object>()), enableNotifications: vi.fn() }));
vi.mock('./api', () => ({ habitsApi: { view: vi.fn(), setPreferences: vi.fn() } }));

const enable = enableNotifications as Mock;
const save = habitsApi.setPreferences as Mock;
const setRecap = dashboardApi.setRecap as Mock;
const prefs = habitsView().preferences;
const toggle = (name: string | RegExp) => screen.getByRole('switch', { name });

beforeEach(() => {
  enable.mockReset().mockResolvedValue(undefined);
  save.mockReset().mockImplementation(async (_id, p) => p);
  setRecap.mockReset().mockImplementation(async (_id, enabled) => ({ enabled }));
});

describe('My own settings (spec 006 US4)', () => {
  const show = (over = {}) => renderAt([{ path: '/', element: <HabitSettings budgetId={BUDGET_ID} /> }], '/', [habitsEntry({ preferences: { ...prefs, ...over } })]);

  it('hides the streak for me only', async () => {
    await show();
    await userEvent.click(toggle('Jours de suite'));
    await waitFor(() => expect(toggle('Jours de suite')).not.toBeChecked());
    expect(save).toHaveBeenCalledWith(BUDGET_ID, { ...prefs, streak: false });
    expect(enable).not.toHaveBeenCalled();
  });

  it('asks for the permission before nudging, then lets me choose the hour', async () => {
    await show();
    expect(screen.queryByText('Heure du rappel')).toBeNull();
    await userEvent.click(toggle(/^Un petit rappel par jour/));
    await screen.findByText('Heure du rappel');
    expect(enable).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole('button', { name: /suivant|plus tard|augmenter/i }));
    await waitFor(() => expect(save).toHaveBeenLastCalledWith(BUDGET_ID, { ...prefs, nudges: true, nudgeHour: 20 }));
  });

  it('stays off when notifications are refused', async () => {
    enable.mockRejectedValue(new NotificationsRefused('denied'));
    await show();
    await userEvent.click(toggle(/^Un petit rappel par jour/));
    expect(await screen.findByText(/Les notifications sont désactivées pour Two Cents/)).toBeInTheDocument();
    expect(toggle(/^Un petit rappel par jour/)).not.toBeChecked();
    expect(save).not.toHaveBeenCalled();
  });

  it('turns everything off at once', async () => {
    await show({ nudges: true });
    await userEvent.click(screen.getByRole('button', { name: 'Tout désactiver' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Tout désactiver' })).toBeNull());
    expect(save).toHaveBeenCalledWith(BUDGET_ID, { mascot: false, streak: false, badges: false, nudges: false, nudgeHour: 19 });
  });
});

describe('End-of-month notification (spec 005 US9)', () => {
  const show = (enabled: boolean) => renderAt([{ path: '/', element: <RecapSetting budgetId={BUDGET_ID} /> }], '/', [[dashboardKeys.recap(BUDGET_ID), { enabled }]]);
  const name = /^Me prévenir quand un mois est clôturé/;

  it('asks for the permission when turned on', async () => {
    await show(false);
    await userEvent.click(toggle(name));
    await waitFor(() => expect(toggle(name)).toBeChecked());
    expect(enable).toHaveBeenCalledTimes(1);
  });

  it('stays off and explains when notifications are refused', async () => {
    enable.mockRejectedValue(new NotificationsRefused('denied'));
    await show(false);
    await userEvent.click(toggle(name));
    await screen.findByText(/Les notifications sont désactivées pour Two Cents/);
    expect(toggle(name)).not.toBeChecked();
    expect(setRecap).not.toHaveBeenCalled();
  });

  it('turns off without asking anything', async () => {
    await show(true);
    await userEvent.click(toggle(name));
    await waitFor(() => expect(toggle(name)).not.toBeChecked());
    expect(enable).not.toHaveBeenCalled();
  });
});
