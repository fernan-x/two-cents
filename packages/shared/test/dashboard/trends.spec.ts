import { computeTrends, type TrendMonth } from '../../src/domain/dashboard/trends';
import { dashLines, FABIEN, MAELLE, november, on } from '../fixtures/novembre-2026-dashboard';

const lines = (ids: Record<string, string>) => dashLines.map((l) => ({ ...l, categoryId: ids[l.label] ?? null }));
const cats = lines({ Restaurants: 'resto', Courses: 'food', Carburant: 'car', Chats: 'cats', Psy: 'health' });
const month = (start: string, end: string, over: Parameters<typeof november>[0] = {}): TrendMonth => ({
  period: { start, end },
  ...november({ lines: cats, status: 'closed', ...over }),
});
const at = (label: string, amount: bigint, date: string) => on(`line:${label}`, `${label}${date}${amount}`, amount, { date });

describe('trends (FR-024)', () => {
  it('200 € then 280 € is +40 %, over full months', () => {
    const t = computeTrends(
      [
        month('2026-10-01', '2026-10-31', { txns: [at('Restaurants', 20000n, '2026-10-30')] }),
        month('2026-11-01', '2026-11-30', { txns: [at('Restaurants', 28000n, '2026-11-02')] }),
      ],
      '2026-12-15',
      FABIEN,
    );
    expect(t.comparedDays).toBeNull();
    expect(t.changes).toEqual([{ categoryId: 'resto', current: 28000n, previous: 20000n, permille: 400 }]);
    expect(t.months.map((m) => [m.start, m.planned, m.spent, m.countedIncome, m.saved])).toEqual([
      ['2026-10-01', 483868n, 20000n, 499000n, 0n],
      ['2026-11-01', 483868n, 28000n, 499000n, 0n],
    ]);
  });

  it('keeps the 3 largest changes in amount, up or down, and marks new ones', () => {
    const t = computeTrends(
      [
        month('2026-10-01', '2026-10-31', { txns: [at('Restaurants', 1000n, '2026-10-01'), at('Courses', 50000n, '2026-10-01'), at('Chats', 100n, '2026-10-01')] }),
        month('2026-11-01', '2026-11-30', { txns: [at('Restaurants', 3000n, '2026-11-01'), at('Courses', 10000n, '2026-11-01'), at('Chats', 200n, '2026-11-01'), at('Carburant', 9000n, '2026-11-01')] }),
      ],
      '2026-12-15',
      FABIEN,
    );
    expect(t.changes.map((c) => [c.categoryId, c.permille])).toEqual([
      ['food', -800],
      ['car', null],
      ['resto', 2000],
    ]);
  });

  it('a month in progress is compared over the same number of days', () => {
    const t = computeTrends(
      [
        month('2026-10-01', '2026-10-31', { txns: [at('Restaurants', 1000n, '2026-10-12'), at('Restaurants', 7000n, '2026-10-13')] }),
        month('2026-11-01', '2026-11-30', { status: 'active', txns: [at('Restaurants', 1500n, '2026-11-12')] }),
      ],
      '2026-11-12',
      FABIEN,
    );
    expect(t.comparedDays).toBe(12);
    expect(t.changes).toEqual([{ categoryId: 'resto', current: 1500n, previous: 1000n, permille: 500 }]);
  });

  it('a shorter previous month is taken whole', () => {
    const t = computeTrends(
      [
        month('2027-02-01', '2027-02-28', { txns: [at('Restaurants', 1000n, '2027-02-28')] }),
        month('2027-03-01', '2027-03-31', { status: 'active', txns: [at('Restaurants', 2000n, '2027-03-30')] }),
      ],
      '2027-03-30',
      FABIEN,
    );
    expect(t.comparedDays).toBe(30);
    expect(t.changes[0]).toMatchObject({ current: 2000n, previous: 1000n });
  });

  it('shows no change with one month, or when the previous month is missing', () => {
    expect(computeTrends([month('2026-11-01', '2026-11-30')], '2026-12-15', FABIEN).changes).toEqual([]);
    const gap = computeTrends(
      [month('2026-09-01', '2026-09-30', { txns: [at('Courses', 1n, '2026-09-01')] }), month('2026-11-01', '2026-11-30')],
      '2026-12-15',
      FABIEN,
    );
    expect(gap.changes).toEqual([]);
    expect(gap.months).toHaveLength(2);
  });

  it("leaves another member's private lines out of the changes, not out of the totals", () => {
    const secret = cats.map((l) => (l.label === 'Psy' ? { ...l, isPrivate: true } : l));
    const psy = (start: string, amount: bigint) => on('line:Psy:maelle', `p${start}`, amount, { date: start });
    const months = [
      month('2026-10-01', '2026-10-31', { lines: secret, txns: [psy('2026-10-01', 1000n)] }),
      month('2026-11-01', '2026-11-30', { lines: secret, txns: [psy('2026-11-01', 9000n)] }),
    ];
    const t = computeTrends(months, '2026-12-15', FABIEN);
    expect(t.changes).toEqual([]);
    expect(t.months[1].spent).toBe(9000n);
    expect(computeTrends(months, '2026-12-15', MAELLE).changes).toHaveLength(1);
  });
});
