import { onlineManager, QueryClient } from '@tanstack/react-query';
import { persistQueryClientRestore, persistQueryClientSave } from '@tanstack/react-query-persist-client';
import Storage from 'expo-sqlite/kv-store';

import { budgetKeys } from '@/features/budgets/query-keys';
import { planningKeys } from '@/features/planning/query-keys';

import { registerTrackingMutations, runTrackingMutation, trackingMutations } from './mutations';
import { appPersistOptions, clearPersistedCache } from './persist';
import { trackingKeys } from './query-keys';

jest.mock('./api', () => ({ trackingApi: { putTransaction: jest.fn() } }));

const DAY = 24 * 60 * 60 * 1000;
const KEY = 'two-cents.tracking-cache';
const clients: QueryClient[] = [];
const newClient = () => {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } } });
  registerTrackingMutations(client);
  clients.push(client);
  return client;
};
const flush = () => new Promise((r) => setTimeout(r, 0));
const queueWrite = (client: QueryClient) =>
  void runTrackingMutation(client, 'create', {
    budgetId: 'b',
    monthStart: '2026-11-01',
    txnId: 't1',
    currency: 'EUR',
    body: { date: '2026-11-10', amountMinor: '100', label: 'x', payer: { kind: 'joint' }, parts: [], origin: 'quick_add' },
  } as never).catch(() => undefined);

const save = (client: QueryClient) => persistQueryClientSave({ queryClient: client, ...appPersistOptions(), buster: '1.0.0' });
const restore = async () => {
  const client = newClient();
  await persistQueryClientRestore({ queryClient: client, ...appPersistOptions() });
  return client;
};
/** The persister writes at most every 500 ms. */
const written = () => new Promise((r) => setTimeout(r, 600));
const age = async (ms: number) => {
  const state = JSON.parse((await Storage.getItem(KEY))!);
  state.timestamp -= ms;
  for (const q of state.clientState.queries) q.state.dataUpdatedAt -= ms;
  await Storage.setItem(KEY, JSON.stringify(state));
};

describe('saved data (research R6)', () => {
  beforeEach(async () => {
    await Storage.removeItem(KEY);
    onlineManager.setOnline(false);
  });
  afterEach(() => {
    onlineManager.setOnline(true);
    for (const c of clients.splice(0)) c.clear();
  });

  it('keeps an unsent write across an app update and after 30 days, but not figures older than 7', async () => {
    const before = newClient();
    before.setQueryData(trackingKeys.hints('b'), { v: 1 });
    queueWrite(before);
    await flush();
    await save(before);
    await written();

    // Saved by version 1.0.0; nothing in the options depends on the version now running.
    const updated = await restore();
    expect(trackingMutations(updated).pending).toHaveLength(1);
    expect(updated.getQueryData(trackingKeys.hints('b'))).toEqual({ v: 1 });

    await age(30 * DAY);
    const later = await restore();
    expect(trackingMutations(later).pending).toHaveLength(1);
    expect(later.getQueryData(trackingKeys.hints('b'))).toBeUndefined();
  });

  it('saves what the home screen needs, and nothing else', async () => {
    const client = newClient();
    const kept = [
      budgetKeys.mine,
      budgetKeys.detail('b'),
      planningKeys.categories('b'),
      planningKeys.month('b', '2026-11-01'),
      ['budgets', 'b', 'dashboard', 1, 'month', '2026-11-01'],
      trackingKeys.transactions('b', '2026-11-01'),
    ];
    const left = [budgetKeys.members('b'), planningKeys.history('b', '2026-11-01', true), ['me', 'sessions']];
    for (const key of [...kept, ...left]) client.setQueryData(key, { v: 1 });
    await save(client);
    await written();
    const restored = await restore();
    for (const key of kept) expect([key, restored.getQueryData(key)]).toEqual([key, { v: 1 }]);
    for (const key of left) expect([key, restored.getQueryData(key)]).toEqual([key, undefined]);
  });

  it('keeps figures whose last refresh failed', async () => {
    onlineManager.setOnline(true);
    const client = newClient();
    client.setQueryData(budgetKeys.mine, { v: 1 });
    await client
      .fetchQuery({ queryKey: budgetKeys.mine, queryFn: () => Promise.reject(new Error('down')), retry: false, staleTime: 0 })
      .catch(() => undefined);
    expect(client.getQueryState(budgetKeys.mine)?.status).toBe('error');
    await save(client);
    await written();
    expect((await restore()).getQueryState(budgetKeys.mine)).toMatchObject({ data: { v: 1 }, status: 'success', error: null });
  });

  it('leaves nothing of the previous person', async () => {
    const client = newClient();
    client.setQueryData(budgetKeys.mine, { v: 1 });
    client.setQueryData(planningKeys.history('b', '2026-11-01', true), { v: 1 });
    queueWrite(client);
    await flush();
    await save(client);
    await written();
    await clearPersistedCache(client);
    expect(await Storage.getItem(KEY)).toBeNull();
    expect(client.getQueryCache().getAll()).toEqual([]);
    expect(client.getMutationCache().getAll()).toEqual([]);
  });
});
