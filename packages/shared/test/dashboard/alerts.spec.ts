import { computeDashboard } from '../../src/domain/dashboard/dashboard';
import { hidePrivate } from '../../src/domain/dashboard/private';
import type { DashboardInput } from '../../src/domain/dashboard/types';
import { FABIEN, MAELLE, november, on, tx, withLine } from '../fixtures/novembre-2026-dashboard';

const alerts = (over: Partial<DashboardInput>) => computeDashboard(november(over)).alerts;
const envelope = withLine('line:Courses', { isEnvelope: true });
/** Both plans positive, so only the alert under test shows. */
const calm = [
  { id: 'a', label: null, membershipId: MAELLE, amount: 300000n, counts: true },
  { id: 'b', label: null, membershipId: FABIEN, amount: 299000n, counts: true },
];

describe('alerts (FR-014 to FR-017)', () => {
  it('raises nothing when nothing needs attention', () => {
    expect(alerts({ incomes: calm })).toEqual([]);
  });

  it('follows the documented order, then amount descending', () => {
    const lines = november().lines.map((l) => (['line:Courses', 'line:Carburant', 'line:Restaurants'].includes(l.id) ? { ...l, isEnvelope: true } : l));
    const result = alerts({
      lines,
      txns: [
        on('line:Courses', 'a', 42000n),
        on('line:Carburant', 'b', 23800n),
        on('line:Restaurants', 'c', 25000n),
        tx({ id: 'd', amount: 60000n }),
      ],
      balances: [{ from: MAELLE, to: FABIEN, amount: 2340n }],
      expected: [{ lineId: 'line:Loyer', expectedOn: '2026-11-05' }],
    });
    expect(result.map((a) => a.type)).toEqual([
      'negative_plan',
      'envelope_over',
      'envelope_over',
      'payment_missing',
      'unplanned_high',
      'envelope_warning',
      'balance',
    ]);
    expect(result[0]).toEqual({ type: 'negative_plan', membershipId: MAELLE, amount: 684n });
    expect(result.slice(1, 3)).toEqual([
      { type: 'envelope_over', lineId: 'line:Restaurants', amount: 5000n, permille: 1250 },
      { type: 'envelope_over', lineId: 'line:Courses', amount: 2000n, permille: 1050 },
    ]);
  });

  it('breaks equal amounts by id, whatever the input order', () => {
    const incomes = [
      { id: 'a', label: null, membershipId: MAELLE, amount: 200684n - 1000n, counts: true },
      { id: 'b', label: null, membershipId: FABIEN, amount: 299000n - 15816n - 1000n, counts: true },
    ];
    const ids = alerts({ incomes }).map((a) => (a.type === 'negative_plan' ? a.membershipId : ''));
    expect(ids).toEqual([FABIEN, MAELLE]);
  });

  it('unplanned spending: exactly 10 % of counted income raises nothing, one cent more does', () => {
    const at = (amount: bigint) => alerts({ incomes: calm, txns: [tx({ id: 'a', amount })] });
    expect(at(59900n)).toEqual([]);
    expect(at(59901n)).toEqual([{ type: 'unplanned_high', amount: 59901n, permille: 100 }]);
    expect(alerts({ incomes: [], txns: [tx({ id: 'a', amount: 1n })] }).some((a) => a.type === 'unplanned_high')).toBe(false);
  });

  it('envelopes: nothing at 80 %, a warning just above and at 100 %, over beyond', () => {
    const at = (amount: bigint) => alerts({ incomes: calm, lines: envelope, txns: [on('line:Courses', 'a', amount)] }).map((a) => a.type);
    expect(at(32000n)).toEqual([]);
    expect(at(32040n)).toEqual(['envelope_warning']);
    expect(at(40000n)).toEqual(['envelope_warning']);
    expect(at(40001n)).toEqual(['envelope_over']);
  });

  it('a payment is missing from the fourth day after the expected one, unless recorded', () => {
    const expected = [{ lineId: 'line:Loyer', expectedOn: '2026-11-05' }];
    expect(alerts({ incomes: calm, expected, today: '2026-11-08' })).toEqual([]);
    expect(alerts({ incomes: calm, expected, today: '2026-11-09' })).toEqual([
      { type: 'payment_missing', lineId: 'line:Loyer', amount: 190000n, expectedOn: '2026-11-05' },
    ]);
    expect(alerts({ incomes: calm, expected, today: '2026-11-20', txns: [on('line:Loyer', 'a', 190000n)] })).toEqual([]);
  });

  it('a Closed month keeps only open balances', () => {
    const result = alerts({
      status: 'closed',
      lines: envelope,
      txns: [on('line:Courses', 'a', 50000n), tx({ id: 'b', amount: 90000n })],
      balances: [{ from: MAELLE, to: FABIEN, amount: 100n }],
    });
    expect(result).toEqual([{ type: 'balance', from: MAELLE, to: FABIEN, amount: 100n }]);
  });

  it("another member's private lines raise nothing, one's own do", () => {
    const input = november({
      incomes: calm,
      lines: withLine('line:Psy:maelle', { isPrivate: true, isEnvelope: true }),
      txns: [on('line:Psy:maelle', 'a', 7000n)],
      expected: [{ lineId: 'line:Psy:maelle', expectedOn: '2026-11-01' }],
    });
    expect(computeDashboard(hidePrivate(input, MAELLE)).alerts.map((a) => a.type)).toEqual(['envelope_over']);
    const seen = hidePrivate(input, FABIEN);
    expect(computeDashboard(seen).alerts).toEqual([]);
    expect(seen.expected).toEqual([]);
  });
});
