import { addDays, daysBetween, type LocalDate, localDateIn } from '../budget-month';

/** An entry made offline counts on the day it was made if it syncs within this many days (FR-007). */
export const LATE_SYNC_DAYS = 7;
const DAY_MS = 86_400_000;

/** The moment a UUID v7 was made; null for any other id. */
function uuidV7Time(id: string): number | null {
  return id[14] === '7' ? Number.parseInt(id.slice(0, 8) + id.slice(9, 13), 16) : null;
}

/**
 * The day a transaction checks in, or null when nobody acted (spec 006 FR-006, FR-007). The app
 * makes transaction ids on the device, so the id holds the real moment of recording, while
 * `createdAt` is when the server received it (research R2).
 */
export function checkInDay(
  txn: { id: string; createdAt: Date; origin: string },
  timeZone: string,
): LocalDate | null {
  if (txn.origin === 'recurring') return null;
  const received = txn.createdAt.getTime();
  const made = txn.origin === 'import' ? null : uuidV7Time(txn.id);
  const trusted = made !== null && made <= received && received - made <= LATE_SYNC_DAYS * DAY_MS;
  return localDateIn(new Date(trusted ? made : received), timeZone);
}

/**
 * The day a "nothing spent" confirmation counts for (research R4): the day itself when it is today,
 * recent enough to have been made offline, or left without an entry by a deletion; otherwise today.
 * Null for a day that has not come yet.
 */
export function resolveConfirmedDay(
  day: LocalDate,
  today: LocalDate,
  correctable: readonly LocalDate[],
): LocalDate | null {
  if (day > today) return null;
  if (daysBetween(day, today) <= LATE_SYNC_DAYS || correctable.includes(day)) return day;
  return today;
}

/** The Monday of the week holding `day`. */
export function weekStart(day: LocalDate): LocalDate {
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
  return addDays(day, -((weekday + 6) % 7));
}
