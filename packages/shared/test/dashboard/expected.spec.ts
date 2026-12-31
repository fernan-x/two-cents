import { type ExpectedInput, expectedPayments } from '../../src/domain/dashboard/expected';
import { dashLines, on } from '../fixtures/novembre-2026-dashboard';

const november = { start: '2026-11-01', end: '2026-11-30' };
const loyer = dashLines.find((l) => l.label === 'Loyer')!;
const previousLoyer = { id: 'oct:Loyer', seriesId: loyer.seriesId };
const paid = (date: string, id = date) => on('oct:Loyer', id, 190000n, { date });

const run = (over: Partial<ExpectedInput>) =>
  expectedPayments({ period: november, lines: [loyer], rules: [], previousLines: [previousLoyer], previousTxns: [], ...over });
const rule = (dayOfMonth: number, over = {}) => ({ seriesId: loyer.seriesId, dayOfMonth, active: true, startsOn: '2026-01-01', ...over });

describe('expected payments (FR-016)', () => {
  it('uses the active rule first, else the day of the first transaction last month', () => {
    expect(run({ rules: [rule(3)], previousTxns: [paid('2026-10-05')] })).toEqual([{ lineId: loyer.id, expectedOn: '2026-11-03' }]);
    expect(run({ previousTxns: [paid('2026-10-20'), paid('2026-10-05')] })).toEqual([{ lineId: loyer.id, expectedOn: '2026-11-05' }]);
    expect(run({})).toEqual([]);
  });

  it('clamps to the last day of the period', () => {
    expect(run({ previousTxns: [paid('2026-10-31')] })).toEqual([{ lineId: loyer.id, expectedOn: '2026-11-30' }]);
  });

  it('follows a month start day other than 1', () => {
    const period = { start: '2026-10-28', end: '2026-11-27' };
    expect(run({ period, rules: [rule(30)] })).toEqual([{ lineId: loyer.id, expectedOn: '2026-10-30' }]);
    expect(run({ period, rules: [rule(5)] })).toEqual([{ lineId: loyer.id, expectedOn: '2026-11-05' }]);
  });

  it('ignores a paused rule, a rule that has not started, and refunds', () => {
    expect(run({ rules: [rule(3, { active: false })] })).toEqual([]);
    expect(run({ rules: [rule(3, { startsOn: '2026-12-01' })] })).toEqual([]);
    expect(run({ previousTxns: [on('oct:Loyer', 'r', -100n, { date: '2026-10-02' })] })).toEqual([]);
  });

  it('leaves out envelopes without a rule, and keeps those with one', () => {
    const lines = [{ ...loyer, isEnvelope: true }];
    expect(run({ lines, previousTxns: [paid('2026-10-05')] })).toEqual([]);
    expect(run({ lines, rules: [rule(3)] })).toHaveLength(1);
  });

  it('matches last month by series, not by label', () => {
    expect(run({ previousLines: [{ id: 'oct:Loyer', seriesId: 'other' }], previousTxns: [paid('2026-10-05')] })).toEqual([]);
  });
});
