import { addDays, fluffLevel, mascotMood, streakRecord, worstOverrun } from '../../src/domain';

const today = '2026-11-20';
const mood = (over: Partial<Parameters<typeof mascotMood>[0]> = {}) =>
  mascotMood({ today, celebrating: false, lastCheckIn: today, overrun: false, leftOver: 0n, ...over });
const run = (from: string, n: number) => Array.from({ length: n }, (_, i) => addDays(from, i));

describe('mascotMood (FR-019)', () => {
  it('takes the first that applies: zoomies, asleep, puppy eyes, smile, calm', () => {
    const all = { celebrating: true, lastCheckIn: '2026-11-01', overrun: true };
    expect(mood(all)).toBe('zoomies');
    expect(mood({ ...all, celebrating: false })).toBe('asleep');
    expect(mood({ overrun: true })).toBe('puppy_eyes');
    expect(mood()).toBe('smile');
    expect(mood({ leftOver: -1n })).toBe('calm');
    expect(mood({ leftOver: null })).toBe('calm');
  });

  it('sleeps after 3 full days without a check-in, not before', () => {
    expect(mood({ lastCheckIn: '2026-11-19' })).toBe('smile');
    expect(mood({ lastCheckIn: '2026-11-17' })).toBe('calm');
    expect(mood({ lastCheckIn: '2026-11-16' })).toBe('asleep');
  });

  it('is calm when nobody ever checked in', () => {
    expect(mood({ lastCheckIn: null })).toBe('calm');
  });
});

describe('worstOverrun', () => {
  it('is the largest, never a private one (FR-048)', () => {
    const envelopes = [
      { lineId: 'a', over: '0' },
      { lineId: 'b', over: '500' },
      { lineId: 'c', over: '1000' },
      { lineId: 'secret', over: '9000' },
    ];
    expect(worstOverrun(envelopes, new Set(['secret']))).toBe('c');
    expect(worstOverrun(envelopes.slice(3), new Set(['secret']))).toBeNull();
    expect(worstOverrun(envelopes.slice(0, 1), new Set())).toBeNull();
  });
});

describe('fluffLevel (FR-020)', () => {
  it('has 5 levels, at 0, 3, 7, 14 and 30 days', () => {
    expect([0, 2, 3, 6, 7, 13, 14, 29, 30, 400].map(fluffLevel)).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
  });
});

describe('streakRecord (FR-021)', () => {
  // 2026-11-02 is a Monday.
  it('is named by the day the run began, once it reaches 7 days', () => {
    expect(streakRecord(run('2026-11-02', 6), '2026-11-07')).toBeNull();
    expect(streakRecord(run('2026-11-02', 7), '2026-11-08')).toBe('2026-11-02');
    expect(streakRecord(run('2026-11-02', 12), '2026-11-13')).toBe('2026-11-02');
  });

  it('waits until the previous best is passed', () => {
    const before = run('2026-10-01', 9);
    expect(streakRecord([...before, ...run('2026-11-02', 9)], '2026-11-10')).toBeNull();
    expect(streakRecord([...before, ...run('2026-11-02', 10)], '2026-11-11')).toBe('2026-11-02');
  });

  it('ends with the run', () => {
    expect(streakRecord(run('2026-11-02', 8), '2026-11-20')).toBeNull();
  });
});
