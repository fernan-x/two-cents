import { adjustedAmount, isReviewable, reviewSummary } from '../../src/domain';

describe('isReviewable (FR-012)', () => {
  const month = { status: 'active' as const, periodEnd: '2026-11-30' };
  it('opens 3 days before the end and stays open until closed', () => {
    expect(isReviewable(month, '2026-11-26')).toBe(false);
    expect(isReviewable(month, '2026-11-27')).toBe(true);
    expect(isReviewable(month, '2027-02-01')).toBe(true);
    expect(isReviewable({ ...month, status: 'closed' }, '2026-12-01')).toBe(false);
    expect(isReviewable({ ...month, status: 'draft' }, '2026-12-01')).toBe(false);
  });
});

describe('reviewSummary (FR-013, FR-016)', () => {
  const env = (lineId: string, planned: string, spent: string | null) => ({
    lineId,
    label: lineId,
    plannedMinor: planned,
    spentMinor: spent,
  });
  const input = {
    envelopes: [
      env('Courses', '40000', '42000'),
      env('Essence', '20000', '17000'),
      env('Exact', '1000', '1000'),
      env('Unused', '5000', null),
      env('Secret', '1000', '9000'),
    ],
    unplanned: [
      { id: 't1', label: 'Restaurant', amountMinor: '3000', lineId: null },
      { id: 't2', label: 'Bijoutier', amountMinor: '9000', lineId: 'Secret' },
      { id: 't3', label: 'Remboursement', amountMinor: '-500', lineId: null },
    ],
    privateLineIds: new Set(['Secret']),
  };

  it('separates what went well from what drifted, largest first', () => {
    const s = reviewSummary(input);
    expect(s.wentWell.map((e) => [e.label, e.leftMinor])).toEqual([
      ['Essence', '3000'],
      ['Exact', '0'],
    ]);
    expect(s.drifted).toEqual([
      { kind: 'unplanned', id: 't1', label: 'Restaurant', amountMinor: '3000' },
      { kind: 'envelope', id: 'Courses', label: 'Courses', amountMinor: '2000' },
    ]);
  });

  it('never holds a private label, the reader’s own included', () => {
    expect(JSON.stringify(reviewSummary(input))).not.toMatch(/Secret|Bijoutier/);
  });

  it('keeps at most 5 drifts', () => {
    const many = Array.from({ length: 9 }, (_, i) => env(`E${i}`, '100', String(200 + i)));
    const s = reviewSummary({ envelopes: many, unplanned: [], privateLineIds: new Set() });
    expect(s.drifted.map((d) => d.label)).toEqual(['E8', 'E7', 'E6', 'E5', 'E4']);
  });
});

describe('adjustedAmount (R5)', () => {
  const custom = (shares: Record<string, bigint>) => ({ splitMode: 'custom' as const, shares });
  const order = ['m', 'f'];

  it('keeps the proportions of a custom split, to the cent', () => {
    expect(adjustedAmount(custom({ m: 10000n, f: 30000n }), 45001n, order)).toEqual({
      entry: 'shares',
      shares: [
        { membershipId: 'm', amountMinor: '11250' },
        { membershipId: 'f', amountMinor: '33751' },
      ],
    });
  });

  it('splits equally when every share is 0', () => {
    expect(adjustedAmount(custom({ m: 0n, f: 0n }), 101n, order)).toEqual({
      entry: 'shares',
      shares: [
        { membershipId: 'm', amountMinor: '51' },
        { membershipId: 'f', amountMinor: '50' },
      ],
    });
  });

  it('gives a total to every other split and to personal lines', () => {
    for (const splitMode of ['equal', 'proportional', 'one_payer', null] as const)
      expect(adjustedAmount({ splitMode, shares: { m: 1n } }, 500n, order)).toEqual({ entry: 'total', totalMinor: '500' });
  });
});
