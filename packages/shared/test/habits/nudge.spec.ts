import { chooseNudge, localHourIn, type NudgeBudget } from '../../src/domain';

const budget = (over: Partial<NudgeBudget> = {}): NudgeBudget => ({
  budgetId: 'b1',
  review: null,
  checkedInToday: false,
  streakShown: true,
  checkInNudgesSinceLastCheckIn: 0,
  lastCheckInNudgeOn: null,
  ...over,
});
const today = '2026-11-28';
const ready = { monthId: 'nov', nudgesSent: 0 };

describe('chooseNudge (FR-027)', () => {
  it('prefers the review, over all budgets', () => {
    expect(chooseNudge([budget(), budget({ budgetId: 'b2', review: ready })], today)).toEqual({
      kind: 'review',
      budgetId: 'b2',
      monthId: 'nov',
    });
  });

  it('mentions a review at most twice, then falls back to the check-in', () => {
    expect(chooseNudge([budget({ review: { ...ready, nudgesSent: 1 } })], today)?.kind).toBe('review');
    expect(chooseNudge([budget({ review: { ...ready, nudgesSent: 2 } })], today)?.kind).toBe('check_in');
  });

  it('says nothing after a check-in or when the member hides the streak', () => {
    expect(chooseNudge([budget({ checkedInToday: true })], today)).toBeNull();
    expect(chooseNudge([budget({ streakShown: false })], today)).toBeNull();
  });

  it('slows to one a week after 3 without an answer', () => {
    const tired = (last: string) => budget({ checkInNudgesSinceLastCheckIn: 3, lastCheckInNudgeOn: last });
    expect(chooseNudge([tired('2026-11-22')], today)).toBeNull();
    expect(chooseNudge([tired('2026-11-21')], today)?.kind).toBe('check_in');
  });
});

describe('localHourIn', () => {
  it('gives the hour where the member is', () => {
    const now = new Date('2026-11-28T18:10:00Z');
    expect(localHourIn(now, 'Europe/Paris')).toBe(19);
    expect(localHourIn(now, 'America/New_York')).toBe(13);
    expect(localHourIn(new Date('2026-11-28T23:10:00Z'), 'Europe/Paris')).toBe(0);
  });
});
