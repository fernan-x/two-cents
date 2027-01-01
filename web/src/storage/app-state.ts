import { Me } from '@two-cents/shared/contracts';

import { type Storage, storage } from './db';

/** Typed access to the `app` store (data-model.md). */
export function createAppState(open: () => Promise<Storage>) {
  return {
    /** Null when nothing is saved, or when an older or newer app saved something else. */
    async getMe(): Promise<Me | null> {
      const parsed = Me.safeParse(await (await open()).app.get('me'));
      return parsed.success ? parsed.data : null;
    },
    setMe: async (me: Me) => (await open()).app.set('me', me),

    /** Set when a sign-out must still reach the server: the session is then never restored (research R6). */
    isSignOutPending: async () => (await (await open()).app.get('signOutPending')) === true,
    setSignOutPending: async (pending: boolean) => {
      const { app } = await open();
      return pending ? app.set('signOutPending', true) : app.delete('signOutPending');
    },

    /** Who accepted notifications in this browser. */
    async getNotifiedMember(): Promise<string | null> {
      const id = await (await open()).app.get('notifiedMember');
      return typeof id === 'string' ? id : null;
    },
    setNotifiedMember: async (id: string | null) => {
      const { app } = await open();
      return id ? app.set('notifiedMember', id) : app.delete('notifiedMember');
    },

    /** Single-key shortcuts are on unless turned off. */
    shortcutsOn: async () => (await (await open()).app.get('shortcuts')) !== false,
    setShortcutsOn: async (on: boolean) => (await open()).app.set('shortcuts', on),
  };
}

export const appState = createAppState(storage);
