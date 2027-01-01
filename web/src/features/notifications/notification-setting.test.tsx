import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Mock } from 'vitest';

import { renderAt } from '@/features/dashboard/test-utils';

import { disableNotifications, enableNotifications, notificationState, NotificationsRefused } from './browser';
import { NotificationSetting } from './notification-setting';

vi.mock('./browser', async (original) => ({ ...(await original<object>()), notificationState: vi.fn(), enableNotifications: vi.fn(), disableNotifications: vi.fn() }));
const state = notificationState as Mock;
const enable = enableNotifications as Mock;
const disable = disableNotifications as Mock;
const toggle = () => screen.getByRole('switch', { name: /^Notifications sur ce navigateur/ });
const show = () => renderAt([{ path: '/', element: <NotificationSetting /> }], '/', []);

beforeEach(() => {
  state.mockReset().mockResolvedValue('off');
  enable.mockReset().mockImplementation(async () => void state.mockResolvedValue('on'));
  disable.mockReset().mockImplementation(async () => void state.mockResolvedValue('off'));
});

describe('notification setting (spec 007 US6)', () => {
  it('turns on and off, and asks nothing by itself', async () => {
    await show();
    await waitFor(() => expect(toggle()).toBeEnabled());
    expect(enable).not.toHaveBeenCalled();
    await userEvent.click(toggle());
    await waitFor(() => expect(toggle()).toBeChecked());
    await userEvent.click(toggle());
    await waitFor(() => expect(toggle()).not.toBeChecked());
    expect(disable).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['install', /ajoutez d’abord Two Cents à l’écran d’accueil/],
    ['unsupported', /ne peut pas recevoir de notifications/],
    ['denied', /réglages du navigateur/],
    ['unavailable', /pas disponibles pour le moment/],
  ])('explains "%s" instead of offering the switch', async (now, text) => {
    state.mockResolvedValue(now);
    await show();
    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(toggle()).toBeDisabled();
    expect(toggle()).not.toBeChecked();
  });

  it('can be tried again after the question was closed', async () => {
    enable.mockRejectedValueOnce(new NotificationsRefused('dismissed'));
    await show();
    await waitFor(() => expect(toggle()).toBeEnabled());
    await userEvent.click(toggle());
    expect(await screen.findByText(/choisissez « Autoriser »/)).toBeInTheDocument();
    await waitFor(() => expect(toggle()).toBeEnabled());
    await userEvent.click(toggle());
    await waitFor(() => expect(toggle()).toBeChecked());
  });
});
