import { daysBetween, type LocalDate } from '../budget-month';

export const MASCOT_MOODS = ['zoomies', 'asleep', 'puppy_eyes', 'smile', 'calm'] as const;
export type MascotMood = (typeof MASCOT_MOODS)[number];

/** Full days without a check-in before the dog falls asleep (FR-019). */
export const ASLEEP_AFTER_DAYS = 3;
/** Streaks at which the coat gets fluffier (FR-020). */
export const FLUFF_STREAKS = [0, 3, 7, 14, 30] as const;

/** The coat's size for a streak, from 1 (neat) to 5 (giant cloud). */
export function fluffLevel(streak: number): number {
  return Math.max(1, FLUFF_STREAKS.filter((s) => streak >= s).length);
}

/** The first mood that applies (FR-019). */
export function mascotMood(input: {
  today: LocalDate;
  /** A celebration this member has not seen. */
  celebrating: boolean;
  /** Null when nobody ever checked in. */
  lastCheckIn: LocalDate | null;
  /** A non-private envelope of the current month is over plan. */
  overrun: boolean;
  /** Projected left over of the household; null without a plan. */
  leftOver: bigint | null;
}): MascotMood {
  if (input.celebrating) return 'zoomies';
  const missed = input.lastCheckIn === null ? null : daysBetween(input.lastCheckIn, input.today) - 1;
  if (missed !== null && missed >= ASLEEP_AFTER_DAYS) return 'asleep';
  if (input.overrun) return 'puppy_eyes';
  if (missed !== null && missed <= 0 && input.leftOver !== null && input.leftOver >= 0n) return 'smile';
  return 'calm';
}

/** The envelope most over plan. Private ones are ignored: the dog's face would reveal them (FR-048). */
export function worstOverrun(
  envelopes: readonly { lineId: string; over: string }[],
  privateLineIds: ReadonlySet<string>,
): string | null {
  let worst: { lineId: string; over: bigint } | null = null;
  for (const e of envelopes) {
    const over = BigInt(e.over);
    if (over > (worst?.over ?? 0n) && !privateLineIds.has(e.lineId)) worst = { lineId: e.lineId, over };
  }
  return worst?.lineId ?? null;
}
