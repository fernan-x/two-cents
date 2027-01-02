import { IDBFactory } from 'fake-indexeddb';

/** A fresh copy of the module is the page after a reload. */
const load = async () => {
  vi.resetModules();
  return import('./pending-invite');
};
beforeEach(() => Object.defineProperty(globalThis, 'indexedDB', { value: new IDBFactory(), configurable: true, writable: true }));

describe('pendingInvite (FR-015)', () => {
  it('keeps a normalized code through sign-up, even after a reload, until cleared', async () => {
    const { pendingInvite } = await load();
    await pendingInvite.save('abc-12o');
    expect(await pendingInvite.peek()).toBe('ABC120');
    const reloaded = (await load()).pendingInvite;
    expect(await reloaded.peek()).toBe('ABC120');
    await reloaded.clear();
    expect(await reloaded.peek()).toBeNull();
  });

  it('ignores something that is not a code', async () => {
    const { pendingInvite } = await load();
    await pendingInvite.save('not a code');
    expect(await pendingInvite.peek()).toBeNull();
  });

  it('asks for an invitation code once after sign-up (FR-016a)', async () => {
    const { signUpPrompt } = await load();
    expect(signUpPrompt.consume()).toBe(false);
    signUpPrompt.mark();
    expect(signUpPrompt.consume()).toBe(true);
    expect(signUpPrompt.consume()).toBe(false);
  });
});
