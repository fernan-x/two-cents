import { IDBFactory } from 'fake-indexeddb';

import { me } from '../../test/fixtures';
import { openStorage } from './db';
import { createAppState } from './app-state';
import { eraseBudget, eraseEverything, eraseSession } from './erase';

const expense = (budgetId: string) => ({ format: 1, userId: me.id, budgetId, scope: 't1', kind: 'create' as const, payload: {}, state: 'waiting' as const, attempts: 0 });
const figures = (key: string, budgetId: string | null) => ({ key, budgetId, data: { n: 1 }, updatedAt: 5 });

describe.each([
  ['IndexedDB', () => openStorage(new IDBFactory())],
  ['memory, when the browser refuses', () => openStorage({ open: () => { throw new DOMException('no', 'SecurityError'); } } as unknown as IDBFactory)],
  ['memory, without IndexedDB', () => openStorage(undefined)],
])('storage in %s', (name, open) => {
  it('says whether it survives a reload', async () => {
    expect((await open()).persistent).toBe(name === 'IndexedDB');
  });

  it('keeps values, and records in the order they were added', async () => {
    const db = await open();
    await db.app.set('shortcuts', false);
    expect(await db.app.get('shortcuts')).toBe(false);
    await db.app.delete('shortcuts');
    expect(await db.app.get('shortcuts')).toBeUndefined();
    const first = await db.outbox.add(expense('b1'));
    const second = await db.outbox.add({ ...expense('b1'), kind: 'patch' });
    expect(second).toBeGreaterThan(first);
    await db.outbox.update(first, { state: 'refused' });
    // Sent or erased meanwhile: it does not come back.
    await db.outbox.update(999, { state: 'refused' });
    expect((await db.outbox.all()).map((r) => [r.kind, r.state])).toEqual([['create', 'refused'], ['patch', 'waiting']]);
    await db.queries.put(figures('q', null));
    await db.queries.put({ ...figures('q', null), updatedAt: 9 });
    expect(await db.queries.all()).toEqual([{ ...figures('q', null), updatedAt: 9 }]);
  });

  const filled = async () => {
    const db = await open();
    await db.app.set('me', me);
    await db.app.set('pendingInvite', 'ABC');
    await db.queries.put(figures('a', 'b1'));
    await db.queries.put(figures('b', 'b2'));
    await db.queries.put(figures('c', null));
    await db.outbox.add(expense('b1'));
    await db.outbox.add(expense('b2'));
    return db;
  };
  const left = async (db: Awaited<ReturnType<typeof open>>) => ({
    me: (await db.app.get('me')) !== undefined,
    invite: await db.app.get('pendingInvite'),
    queries: (await db.queries.all()).map((q) => q.key),
    outbox: (await db.outbox.all()).map((r) => r.budgetId),
  });

  it('erases everything on sign-out and account deletion', async () => {
    const db = await filled();
    await eraseEverything(db);
    expect(await left(db)).toEqual({ me: false, invite: undefined, queries: [], outbox: [] });
  });

  it('keeps unsent expenses when the server ends the session', async () => {
    const db = await filled();
    await eraseSession(db);
    expect(await left(db)).toEqual({ me: false, invite: 'ABC', queries: [], outbox: ['b1', 'b2'] });
  });

  it('erases one budget on loss of access', async () => {
    const db = await filled();
    await eraseBudget(db, 'b1');
    expect(await left(db)).toEqual({ me: true, invite: 'ABC', queries: ['b', 'c'], outbox: ['b2'] });
  });
});

it('ignores a saved profile it cannot read', async () => {
  const db = await openStorage(new IDBFactory());
  const state = createAppState(async () => db);
  await db.app.set('me', { ...me, email: 3 });
  expect(await state.getMe()).toBeNull();
  await state.setMe(me);
  expect(await state.getMe()).toEqual(me);
});
