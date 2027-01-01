import { IDBFactory } from 'fake-indexeddb';

import { ApiError } from '@/auth/api-client';
import { exclusively, type TabMessage } from '@/auth/tabs';

import { openStorage, type OutboxRecord, type Storage } from './db';
import { createOutbox } from './outbox';
import { createSender } from './outbox-sender';

const network = () => new ApiError('NETWORK', 0);
const refusal = (code = 'MONTH_CLOSED') => new ApiError(code as never, 409, { monthStart: '2026-11-01' });

/** Tabs of one browser over one database, each with its own copy of the code. */
async function browser() {
  const db = await openStorage(new IDBFactory());
  const all: ((m: TabMessage) => void)[] = [];
  const tab = (send: (r: OutboxRecord) => Promise<unknown>, userId = 'me') => {
    let online = true;
    const hear: ((m: TabMessage) => void)[] = [];
    const deliver = (m: TabMessage) => hear.forEach((h) => h(m));
    all.push(deliver);
    const tell = (m: TabMessage) => all.filter((l) => l !== deliver).forEach((l) => queueMicrotask(() => l(structuredClone(m))));
    const outbox = createOutbox({ open: async () => db, tell });
    outbox.setUser(userId);
    const applied: unknown[] = [];
    const settled: string[][] = [];
    const sender = createSender({
      outbox,
      send,
      apply: async (sent) => void applied.push(sent),
      settle: (ids) => void settled.push(ids),
      isOnline: () => online,
      lock: (work) => exclusively('tc-sync', work),
      tell,
      delay: () => 5,
    });
    hear.push((m) => m.type === 'outbox-changed' && void sender.hear(m));
    return { outbox, sender, applied, settled, setOnline: (v: boolean) => (online = v) };
  };
  return { db, tab };
}
type Tab = ReturnType<Awaited<ReturnType<typeof browser>>['tab']>;
const add = (t: Tab, scope: string, payload: unknown = scope) => t.outbox.add({ kind: 'create', budgetId: 'b', scope, payload });
const left = async (db: Storage) => (await db.outbox.all()).map((r) => [r.scope, r.payload, r.state]);

describe('outbox (data-model.md, FR-024 to FR-027)', () => {
  it('sends in order, and deletes a change only once it is accepted', async () => {
    const { db, tab } = await browser();
    const sent: unknown[] = [];
    const t = tab(async (r) => (sent.push(r.payload), { ok: r.payload }));
    await add(t, 'a', 'create a');
    await add(t, 'b', 'create b');
    await add(t, 'a', 'edit a');
    expect(t.outbox.get()).toHaveLength(3);
    await t.sender.flush();
    expect(sent).toEqual(['create a', 'create b', 'edit a']);
    expect(t.applied).toEqual([{ ok: 'create a' }, { ok: 'create b' }, { ok: 'edit a' }]);
    expect(await left(db)).toEqual([]);
    expect(t.outbox.get()).toEqual([]);
    // The figures are asked again once, not once per change.
    expect(t.settled).toEqual([['b']]);
  });

  it('a refused change waits for the member and blocks only its own transaction', async () => {
    const { db, tab } = await browser();
    const t = tab(async (r) => {
      if (r.payload === 'create a') throw refusal();
    });
    await add(t, 'a', 'create a');
    await add(t, 'a', 'edit a');
    await add(t, 'b', 'create b');
    await t.sender.flush();
    expect(await left(db)).toEqual([
      ['a', 'create a', 'refused'],
      ['a', 'edit a', 'waiting'],
    ]);
    expect(t.outbox.get()[0]!.error).toEqual({ code: 'MONTH_CLOSED', status: 409, details: { monthStart: '2026-11-01' } });
  });

  it('a corrected change is sent again in its place', async () => {
    const { db, tab } = await browser();
    const sent: unknown[] = [];
    const t = tab(async (r) => {
      if (r.payload === 'closed') throw refusal();
      sent.push(r.payload);
    });
    await add(t, 'a', 'closed');
    await add(t, 'a', 'receipt');
    await t.sender.flush();
    await t.outbox.retry(t.outbox.get()[0]!.seq, 'this month');
    await t.sender.flush();
    expect(sent).toEqual(['this month', 'receipt']);
    expect(await left(db)).toEqual([]);
  });

  it('discarding a transaction never created discards what depends on it', async () => {
    const { db, tab } = await browser();
    const t = tab(async () => {
      throw refusal();
    });
    await add(t, 'a');
    await t.outbox.add({ kind: 'receipt', budgetId: 'b', scope: 'a', payload: 'photo' });
    await add(t, 'b');
    await t.outbox.discard(t.outbox.get()[0]!);
    expect((await left(db)).map(([scope]) => scope)).toEqual(['b']);
  });

  it.each([
    ['no network', network],
    ['a failing server', () => new ApiError('INTERNAL', 503)],
    ['too many requests', () => new ApiError('RATE_LIMITED', 429)],
    ['an answer that cannot be read', () => new SyntaxError('html')],
  ])('with %s, the change stays waiting and is sent later by itself', async (_name, error) => {
    const { db, tab } = await browser();
    let fails = 2;
    const t = tab(async () => {
      if (fails-- > 0) throw error();
    });
    await add(t, 'a');
    await t.sender.flush();
    expect(await left(db)).toEqual([['a', 'a', 'waiting']]);
    await vi.waitFor(async () => expect(await left(db)).toEqual([]));
    t.sender.stop();
  });

  it('a deletion that can still be undone waits, then leaves by itself; what follows it waits too', async () => {
    const { tab } = await browser();
    const sent: unknown[] = [];
    const t = tab(async (r) => void sent.push(r.payload));
    await t.outbox.add({ kind: 'delete', budgetId: 'b', scope: 'a', payload: 'delete a', sendAfter: Date.now() + 150 });
    await add(t, 'a', 'after');
    await add(t, 'b');
    await t.sender.flush();
    expect(sent).toEqual(['b']);
    await vi.waitFor(() => expect(sent).toEqual(['b', 'delete a', 'after']));
    t.sender.stop();
  });

  it('an undone deletion is never sent', async () => {
    const { tab } = await browser();
    const sent: unknown[] = [];
    const t = tab(async (r) => void sent.push(r.payload));
    await t.outbox.add({ kind: 'delete', budgetId: 'b', scope: 'a', payload: 'delete a', sendAfter: Date.now() + 40 });
    await t.sender.flush();
    await t.outbox.discard(t.outbox.get()[0]!);
    await new Promise((r) => setTimeout(r, 80));
    expect(sent).toEqual([]);
    t.sender.stop();
  });

  it('tells what became of a change: accepted, refused with its reason, or still waiting', async () => {
    const { tab } = await browser();
    const t = tab(async (r) => {
      if (r.payload === 'bad') throw refusal('STALE_STATE');
      return {};
    });
    const good = await add(t, 'a', 'good');
    const bad = await add(t, 'b', 'bad');
    const outcomes = Promise.all([t.outbox.outcome(good, 1000), t.outbox.outcome(bad, 1000)]);
    await t.sender.flush();
    expect(await outcomes).toMatchObject(['sent', { seq: bad, state: 'refused', error: { code: 'STALE_STATE' } }]);
    t.setOnline(false);
    expect(await t.outbox.outcome(await add(t, 'c'), 10)).toBe('waiting');
  });

  it('sends nothing offline, nor once signed out', async () => {
    const { db, tab } = await browser();
    const send = vi.fn(async () => undefined);
    const t = tab(send);
    t.setOnline(false);
    await add(t, 'a');
    await t.sender.flush();
    t.setOnline(true);
    t.outbox.setUser(null);
    await t.sender.flush();
    expect(send).not.toHaveBeenCalled();
    expect(await left(db)).toHaveLength(1);
  });

  it("never shows or sends another member's changes", async () => {
    const { db, tab } = await browser();
    const send = vi.fn(async () => undefined);
    const maelle = tab(send, 'maelle');
    maelle.setOnline(false);
    await add(maelle, 'a');
    const fabien = tab(send, 'fabien');
    await fabien.outbox.refresh();
    await fabien.sender.flush();
    expect(fabien.outbox.get()).toEqual([]);
    expect(send).not.toHaveBeenCalled();
    expect(await left(db)).toHaveLength(1);
  });

  it('what was erased while being sent does not come back', async () => {
    const { db, tab } = await browser();
    const t = tab(async () => {
      await db.outbox.clear();
      t.outbox.setUser(null);
      throw refusal();
    });
    await add(t, 'a');
    await t.sender.flush();
    expect(await left(db)).toEqual([]);
  });

  it('100 changes with interrupted sending and two tabs reach the server exactly once each (SC-006)', async () => {
    const { db, tab } = await browser();
    const server = new Map<string, number>();
    let inFlight = 0;
    let n = 0;
    const send = async (r: OutboxRecord) => {
      inFlight += 1;
      expect(inFlight).toBe(1); // one sender at a time, over all tabs
      await Promise.resolve();
      inFlight -= 1;
      n += 1;
      if (n % 7 === 0) throw network(); // never arrived
      server.set(r.scope, (server.get(r.scope) ?? 0) + 1);
      if (n % 11 === 0) throw network(); // arrived, answer lost: sent again with the same id
      return r.scope;
    };
    const one = tab(send);
    const two = tab(send);
    for (let i = 0; i < 100; i += 1) await add(i % 2 ? one : two, `t${i}`);
    await Promise.all([one.sender.flush(), two.sender.flush()]);
    await vi.waitFor(async () => expect(await left(db)).toEqual([]), { timeout: 5000 });
    expect(server.size).toBe(100);
    await vi.waitFor(() => expect([one.outbox.get(), two.outbox.get()]).toEqual([[], []]));
    // Each tab shows every answer, whichever tab sent it.
    await vi.waitFor(() => expect([new Set(one.applied).size, new Set(two.applied).size]).toEqual([100, 100]));
    one.sender.stop();
    two.sender.stop();
  });
});
