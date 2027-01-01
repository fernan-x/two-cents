import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { BUDGET_ID, renderWith } from '@/features/dashboard/test-utils';
import { registerForPush } from '@/notifications/push-registration';

import { habitsApi } from './api';
import { HabitSettings } from './habit-settings';
import { habitsEntry, habitsView } from './test-utils';

jest.mock('expo-router', () => jest.requireActual('../../../test/router-mock'));
jest.mock('@/features/dashboard/api', () => ({ dashboardApi: {} }));
jest.mock('@/notifications/push-registration', () => ({ registerForPush: jest.fn() }));
jest.mock('./api', () => ({ habitsApi: { view: jest.fn(), setPreferences: jest.fn() } }));

const push = registerForPush as jest.Mock;
const save = habitsApi.setPreferences as jest.Mock;
const prefs = habitsView().preferences;

describe('My own settings (US4)', () => {
  beforeEach(() => {
    push.mockReset();
    save.mockReset().mockImplementation(async (_id, p) => p);
  });
  const show = (over = {}) => renderWith(<HabitSettings budgetId={BUDGET_ID} />, [habitsEntry({ preferences: { ...prefs, ...over } })]);
  const toggle = (label: string) => screen.getByLabelText(label);

  it('hides the streak for me only', async () => {
    await show();
    await fireEvent(toggle('Jours de suite'), 'valueChange', false);
    await waitFor(() => expect(toggle('Jours de suite').props.value).toBe(false));
    expect(save).toHaveBeenCalledWith(BUDGET_ID, { ...prefs, streak: false });
    expect(push).not.toHaveBeenCalled();
  });

  it('asks for the permission before nudging, then lets me choose the hour', async () => {
    push.mockResolvedValue(true);
    await show();
    expect(screen.queryByLabelText('Heure du rappel')).toBeNull();
    await fireEvent(toggle('Un petit rappel par jour'), 'valueChange', true);
    await waitFor(() => expect(toggle('Heure du rappel').props.accessibilityValue).toMatchObject({ min: 9, max: 20, now: 19 }));
    await fireEvent(toggle('Heure du rappel'), 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
    await waitFor(() => expect(save).toHaveBeenLastCalledWith(BUDGET_ID, { ...prefs, nudges: true, nudgeHour: 20 }));
  });

  it('stays off when notifications are refused', async () => {
    push.mockResolvedValue(false);
    await show();
    await fireEvent(toggle('Un petit rappel par jour'), 'valueChange', true);
    await waitFor(() => expect(screen.getByText(/Les notifications sont désactivées/)).toBeTruthy());
    expect(save).not.toHaveBeenCalled();
  });

  it('turns everything off at once', async () => {
    await show({ nudges: true });
    await fireEvent.press(screen.getByRole('button', { name: 'Tout désactiver' }));
    await waitFor(() => expect(save).toHaveBeenCalledWith(BUDGET_ID, { mascot: false, streak: false, badges: false, nudges: false, nudgeHour: 19 }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Tout désactiver' })).toBeNull());
  });
});
