import type { OutboxRecord } from '@/storage/db';

import type { ListData } from './local-transaction';
import type { CreateVars } from './mutations';
import { pendingRow, withChanges } from './waiting';

const START = '2026-11-01';
const create = (txnId: string, amountMinor = '4230', monthStart = START): CreateVars => ({
  budgetId: 'b',
  monthStart,
  txnId,
  currency: 'EUR',
  body: { date: '2026-11-10', amountMinor, label: ' Leclerc ', payer: { kind: 'joint' }, parts: [{ lineId: 'courses', amountMinor }], origin: 'quick_add' },
});
const record = (kind: OutboxRecord['kind'], payload: unknown, state: OutboxRecord['state'] = 'waiting'): OutboxRecord =>
  ({ seq: 1, format: 1, userId: 'me', budgetId: 'b', scope: 's', attempts: 0, kind, payload, state }) as OutboxRecord;
const server = (...ids: string[]): ListData => ({ monthStart: START, revision: '1', transactions: ids.map((id) => ({ ...pendingRow(create(id)), _pending: undefined })) }) as ListData;
const seen = (d: ListData) => d.transactions.map((r) => [r.id, 'amountMinor' in r ? r.amountMinor : null, !!r._pending]);

describe('unsent changes over the server list', () => {
  it('nothing waiting: the very same list', () => {
    const data = server('a');
    expect(withChanges(data, [])).toBe(data);
    expect(withChanges(data, [record('create', create('b', '1', '2026-10-01'))])).toBe(data);
  });
  it('shows a creation once, even when the server already has it', () => {
    const shown = withChanges(server('a'), [record('create', create('b', '1000'))]);
    expect(seen(shown)).toEqual(expect.arrayContaining([['a', '4230', false], ['b', '1000', true]]));
    expect(shown.waiting).toBe(true);
    expect(seen(withChanges(server('b'), [record('create', create('b'))]))).toEqual([['b', '4230', false]]);
  });
  it('shows a create, then its edit, then its deletion', () => {
    const edit = record('patch', { budgetId: 'b', monthStart: START, txnId: 'b', body: { expectedVersion: 1, amountMinor: '-500', parts: [] } });
    const added = [record('create', create('b')), edit];
    expect(seen(withChanges(server(), added))).toEqual([['b', '-500', true]]);
    expect(withChanges(server(), added).transactions[0]).toMatchObject({ isRefund: true, parts: [], label: 'Leclerc' });
    const gone = withChanges(server('a'), [record('delete', { budgetId: 'b', monthStart: START, txnId: 'a', expectedVersion: 1 })]);
    // No row is left to say that totals must be recomputed.
    expect(gone).toMatchObject({ transactions: [], waiting: true });
  });
  it('a refused creation stays visible; a refused edit or deletion shows what the server holds', () => {
    expect(seen(withChanges(server(), [record('create', create('b'), 'refused')]))).toEqual([['b', '4230', true]]);
    const data = server('a');
    expect(withChanges(data, [record('delete', { monthStart: START, txnId: 'a' }, 'refused')])).toBe(data);
  });
});
