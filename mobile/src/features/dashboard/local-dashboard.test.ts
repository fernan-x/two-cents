import type { DashboardInput } from '@two-cents/shared/domain';

import { localDashboard } from './local-dashboard';
import { FABIEN, MAELLE, november, serverDashboard, serverMonth, serverRows, txn } from './test-utils';

/** Before: what the server knows. After: the same month once `added` has been sent. */
const beforeAfter = (added: ReturnType<typeof txn>, viewer: string, over: Partial<DashboardInput> = {}) => {
  const before = november(over);
  const after = { ...before, txns: [...before.txns, added] };
  const rows = serverRows(after, viewer).map((r) => (r.id === added.id && !r.private ? { ...r, _pending: true as const } : r));
  return {
    device: localDashboard(serverMonth(before, viewer), rows, serverDashboard(before, viewer), before.today),
    server: serverDashboard(after, viewer),
  };
};

describe('localDashboard (US1, FR-006)', () => {
  it('without anything waiting, equals the server', () => {
    for (const viewer of [MAELLE, FABIEN]) {
      const input = november();
      expect(localDashboard(serverMonth(input, viewer), serverRows(input, viewer), serverDashboard(input, viewer), input.today)).toEqual(
        serverDashboard(input, viewer),
      );
    }
  });

  it.each([
    ['on an envelope', txn('new', 2500n, 'Essence', { date: '2026-11-12' })],
    ['on no line, paid personally', txn('new', 9900n, null, { date: '2026-11-12', payer: { kind: 'member', membershipId: MAELLE } })],
    ['a refund', txn('new', -1500n, 'Courses', { date: '2026-11-12' })],
  ])('a waiting transaction %s gives what the server returns after sync', (_name, added) => {
    for (const viewer of [MAELLE, FABIEN]) {
      // Maëlle does not see Fabien's private line; Fabien does.
      const { device, server } = beforeAfter(added, viewer);
      expect(device).toEqual(server);
    }
  });

  it('adds a waiting shared expense to the balances the server already knows', () => {
    const added = txn('new', 4000n, 'Courses', { date: '2026-11-12', payer: { kind: 'member', membershipId: MAELLE } });
    const { device } = beforeAfter(added, MAELLE, { balances: [{ from: MAELLE, to: FABIEN, amount: 5000n }] });
    // Maëlle owed 50,00 €; she just paid 20,00 € of Fabien's share.
    expect(device.alerts).toContainEqual({ type: 'balance', from: MAELLE, to: FABIEN, amountMinor: '3000' });
  });
});
