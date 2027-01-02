import { QueryClient } from '@tanstack/react-query';

import { storage } from './db';
import { isSavedKey, restoreSavedQueries, SAVED_QUERY_MAX_AGE, stopSavingQueries } from './saved-queries';

const B = 'b1';
const detail = ['budgets', B, 'detail'];
const savedKeys = async () => (await (await storage()).queries.all()).map((q) => q.key);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

beforeEach(async () => (await storage()).queries.clear());
afterEach(stopSavingQueries);

describe('saved figures (data-model.md `queries`)', () => {
  it('saves the same queries as the phone, and nothing about the account', () => {
    const saved = [['budgets', 'mine'], detail, ['budgets', B, 'dashboard', 1, 'month', 'm'], ['budgets', B, 'planning', 'month', 'm'], ['budgets', B, 'planning', 'categories'], ['budgets', B, 'tracking', 'transactions', 'm'], ['budgets', B, 'habits', 2, 'view']];
    const not = [['me', 'sessions'], ['invitation', 'ABC123'], ['budgets', B, 'planning', 'months'], ['budgets', B, 'members']];
    expect(saved.filter((k) => !isSavedKey(k))).toEqual([]);
    expect(not.filter(isSavedKey)).toEqual([]);
  });

  it('puts figures back after a reload, with their age', async () => {
    const first = new QueryClient();
    await restoreSavedQueries(first);
    const updatedAt = Date.now() - 3_600_000;
    first.setQueryData(detail, { name: 'Maison' }, { updatedAt });
    await vi.waitFor(async () => expect(await savedKeys()).toHaveLength(1), 2000);
    expect((await (await storage()).queries.all())[0]).toMatchObject({ budgetId: B, updatedAt });

    const second = new QueryClient();
    await restoreSavedQueries(second);
    expect(second.getQueryData(detail)).toEqual({ name: 'Maison' });
    expect(second.getQueryState(detail)?.dataUpdatedAt).toBe(updatedAt);
    // Shown at once but not trusted: the page that reads them asks the server again.
    expect(second.getQueryCache().getAll().every((q) => q.state.isInvalidated)).toBe(true);
  });

  it('forgets figures older than 7 days', async () => {
    const db = await storage();
    await db.queries.put({ key: JSON.stringify(detail), budgetId: B, data: {}, updatedAt: Date.now() - SAVED_QUERY_MAX_AGE - 1000 });
    const client = new QueryClient();
    await restoreSavedQueries(client);
    expect(client.getQueryData(detail)).toBeUndefined();
    await vi.waitFor(async () => expect(await savedKeys()).toEqual([]));
  });

  it('writes nothing after it was stopped, even what was waiting', async () => {
    const client = new QueryClient();
    await restoreSavedQueries(client);
    client.setQueryData(detail, { name: 'Maison' });
    await stopSavingQueries();
    client.setQueryData(['budgets', 'mine'], {});
    await wait(700);
    expect(await savedKeys()).toEqual([]);
  });

  it('does not bring back a budget removed before it was written', async () => {
    const client = new QueryClient();
    await restoreSavedQueries(client);
    client.setQueryData(detail, { name: 'Maison' });
    client.removeQueries({ queryKey: detail });
    await wait(700);
    expect(await savedKeys()).toEqual([]);
  });
});
