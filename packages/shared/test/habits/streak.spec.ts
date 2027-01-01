import { checkInDay, computeStreak, resolveConfirmedDay } from '../../src/domain';

const TZ = 'Europe/Paris';
/** A UUID v7 made at `iso`, as the app does. */
const v7 = (iso: string) => {
  const hex = Date.parse(iso).toString(16).padStart(12, '0');
  return `${hex.slice(0, 8)}-${hex.slice(8)}-7abc-8def-0123456789ab`;
};
const day = (id: string, createdAt: string, origin = 'quick_add') =>
  checkInDay({ id, createdAt: new Date(createdAt), origin }, TZ);

describe('checkInDay (FR-006, FR-007)', () => {
  it('is the day the entry was made on the device, not the day it synced', () => {
    expect(day(v7('2026-11-10T20:00:00Z'), '2026-11-12T08:00:00Z')).toBe('2026-11-10');
  });

  it('follows the budget time zone', () => {
    expect(day(v7('2026-11-10T23:30:00Z'), '2026-11-10T23:30:01Z')).toBe('2026-11-11');
  });

  it('counts on the sync day after more than 7 days, or when the device clock is ahead', () => {
    expect(day(v7('2026-11-01T10:00:00Z'), '2026-11-12T10:00:00Z')).toBe('2026-11-12');
    expect(day(v7('2026-11-20T10:00:00Z'), '2026-11-12T10:00:00Z')).toBe('2026-11-12');
    expect(day(v7('2026-11-05T10:00:00Z'), '2026-11-12T10:00:00Z')).toBe('2026-11-05');
  });

  it('uses the server time for other ids and for imports', () => {
    expect(day('6f1f64a0-3b55-4c1e-9d3a-0123456789ab', '2026-11-12T10:00:00Z')).toBe('2026-11-12');
    expect(day(v7('2026-11-10T10:00:00Z'), '2026-11-12T10:00:00Z', 'import')).toBe('2026-11-12');
  });

  it('never counts an automatic transaction', () => {
    expect(day(v7('2026-11-10T10:00:00Z'), '2026-11-10T10:00:00Z', 'recurring')).toBeNull();
  });
});

describe('computeStreak (FR-008)', () => {
  // 2026-11-09 is a Monday.
  const streak = (days: string[], today: string) => computeStreak(days, today);

  it('covers one missed day a week without counting it (US1 independent test)', () => {
    expect(streak(['2026-11-09', '2026-11-10', '2026-11-12'], '2026-11-12')).toEqual({
      current: 3,
      best: 3,
      checkedInToday: true,
      passUsedOn: '2026-11-11',
    });
  });

  it('ends on the second missed day of a week and keeps the best', () => {
    const days = ['2026-11-09', '2026-11-10', '2026-11-12', '2026-11-14'];
    expect(streak(days, '2026-11-14')).toMatchObject({ current: 1, best: 3 });
  });

  it('gives a new pass every Monday', () => {
    expect(streak(['2026-11-14', '2026-11-17'], '2026-11-17')).toEqual({
      current: 2,
      best: 2,
      checkedInToday: true,
      passUsedOn: '2026-11-16',
    });
  });

  it('does not break on a day that is not over', () => {
    expect(streak(['2026-11-10', '2026-11-11'], '2026-11-12')).toEqual({
      current: 2,
      best: 2,
      checkedInToday: false,
      passUsedOn: null,
    });
  });

  it('uses no pass when no streak is running', () => {
    expect(streak(['2026-11-12'], '2026-11-12').passUsedOn).toBeNull();
    expect(streak([], '2026-11-12')).toEqual({ current: 0, best: 0, checkedInToday: false, passUsedOn: null });
  });

  it('counts a day once and ignores days after today', () => {
    expect(streak(['2026-11-12', '2026-11-12', '2026-11-20'], '2026-11-12').current).toBe(1);
  });
});

describe('resolveConfirmedDay (R4)', () => {
  const resolve = (d: string, correctable: string[] = []) => resolveConfirmedDay(d, '2026-11-12', correctable);

  it('accepts today and the last 7 days, sends older days to today, refuses the future', () => {
    expect(resolve('2026-11-12')).toBe('2026-11-12');
    expect(resolve('2026-11-05')).toBe('2026-11-05');
    expect(resolve('2026-11-04')).toBe('2026-11-12');
    expect(resolve('2026-11-13')).toBeNull();
  });

  it('accepts an older day whose entry was deleted (FR-010)', () => {
    expect(resolve('2026-10-20', ['2026-10-20'])).toBe('2026-10-20');
  });
});
