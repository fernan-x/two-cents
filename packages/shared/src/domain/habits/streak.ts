import { addDays, type LocalDate } from '../budget-month';
import { weekStart } from './check-in';

export interface Streak {
  current: number;
  best: number;
  checkedInToday: boolean;
  /** The missed day this week's free pass covered; null while the pass is unused. */
  passUsedOn: LocalDate | null;
}

/**
 * The household's logging streak (FR-008), from the days someone checked in. One missed day a week
 * is covered by the free pass: the streak is kept but does not grow. Today never breaks it.
 */
export function computeStreak(days: Iterable<LocalDate>, today: LocalDate): Streak {
  const checked = new Set(days);
  let first: LocalDate | null = null;
  for (const d of checked) if (d <= today && (first === null || d < first)) first = d;

  let current = 0;
  let best = 0;
  let pass: LocalDate | null = null;
  for (let d = first ?? today; d <= today; d = addDays(d, 1)) {
    if (checked.has(d)) best = Math.max(best, ++current);
    else if (d < today && current > 0) {
      if (pass === null || weekStart(pass) !== weekStart(d)) pass = d;
      else current = 0;
    }
  }
  return {
    current,
    best,
    checkedInToday: checked.has(today),
    passUsedOn: pass !== null && weekStart(pass) === weekStart(today) ? pass : null,
  };
}
