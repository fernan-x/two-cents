import { addDays, type LocalDate } from '../budget-month';
import { weekStart } from './check-in';

export interface Streak {
  current: number;
  best: number;
  checkedInToday: boolean;
  /** The missed day this week's free pass covered; null while the pass is unused. */
  passUsedOn: LocalDate | null;
}

/** A new best streak is celebrated from this many days (FR-021). */
export const RECORD_FROM_DAYS = 7;

interface Walk {
  current: number;
  best: number;
  /** The first day of the running streak. */
  startedOn: LocalDate | null;
  /** The best streak before the running one. */
  previousBest: number;
  pass: LocalDate | null;
}

/** Reads the days in order; one missed day a week is covered while a streak is running. */
function walk(checked: ReadonlySet<LocalDate>, today: LocalDate): Walk {
  let first: LocalDate | null = null;
  for (const d of checked) if (d <= today && (first === null || d < first)) first = d;
  const w: Walk = { current: 0, best: 0, startedOn: null, previousBest: 0, pass: null };
  for (let d = first ?? today; d <= today; d = addDays(d, 1)) {
    if (checked.has(d)) {
      w.startedOn ??= d;
      w.best = Math.max(w.best, ++w.current);
    } else if (d < today && w.current > 0) {
      if (w.pass === null || weekStart(w.pass) !== weekStart(d)) w.pass = d;
      else {
        w.current = 0;
        w.startedOn = null;
        w.previousBest = w.best;
      }
    }
  }
  return w;
}

/**
 * The household's logging streak (FR-008), from the days someone checked in. One missed day a week
 * is covered by the free pass: the streak is kept but does not grow. Today never breaks it.
 */
export function computeStreak(days: Iterable<LocalDate>, today: LocalDate): Streak {
  const checked = new Set(days);
  const { current, best, pass } = walk(checked, today);
  return {
    current,
    best,
    checkedInToday: checked.has(today),
    passUsedOn: pass !== null && weekStart(pass) === weekStart(today) ? pass : null,
  };
}

/** The running streak when it is a new record, named by its first day so it is celebrated once (FR-021). */
export function streakRecord(days: Iterable<LocalDate>, today: LocalDate): LocalDate | null {
  const w = walk(new Set(days), today);
  return w.current >= RECORD_FROM_DAYS && w.current > w.previousBest ? w.startedOn : null;
}
