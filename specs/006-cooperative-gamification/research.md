# Research: Cooperative Gamification

## R1. Rewards are derived, not stored (FR-004)

- **Decision**: Streak, badges, bones and jars are computed on read from transactions, confirmations and closed months. Stored: confirmations, completed reviews, preferences, nudges sent (and in later releases the mascot, goals, challenges and celebrations seen).
- **Rationale**: Creating then deleting a transaction leaves no trace by construction (SC-006).
- **Measured**: p95 of 49 to 64 ms for `GET habits` with 10 800 transactions. It needed a cached date formatter and an index; the first version took 6.7 s.
- **Alternatives considered**: Counters or an event log: need compensation on every edit, delete, reopen and restore.

## R2. The day of a check-in (FR-006, FR-007)

- **Decision**: `checkInDay` uses the time inside the transaction's id. The app makes UUID v7 ids on the device (004 R3), so they hold the real moment of recording. `created_at` is set by the server at sync and would credit the wrong day.
- Limits: a time after `created_at`, or more than 7 days before it, is ignored in favour of `created_at`. Imports use `created_at`; recurring transactions never count. Ids that are not v7 use `created_at`.
- **Alternatives considered**: A new `recordedAt` field: older app versions would not send it, and the information already exists.

## R3. Streak (FR-008)

- **Decision**: Walk the days from the first check-in to today. A missed day uses the week's pass (Monday to Sunday) only while a streak is running; it keeps the streak without adding to it. Today never breaks it.
- `budget.habits_since` is null for new budgets and set by the migration for existing ones; earlier days are ignored (FR-039).

## R4. "Nothing spent" (FR-009, FR-010)

- **Decision**: `PUT …/check-ins/:day`, idempotent, one row per budget and day, with no member. Sent through the existing offline queue.
- Accepted days: today; up to 7 days back (made offline); any day listed as correctable. A day further back counts today (FR-007). A future day is refused.
- *Correctable*: a past day whose only check-in was a transaction deleted in the last 7 days. The server finds it in the change history (`created` and `deleted` records), so the offer survives restarts and works for both members.
- **Known limit**: a modified app could confirm a forgotten day of the last 7. It gains nothing beyond a daily tap.

## R5. Monthly review (FR-012–FR-017)

- **Decision**: `POST …/months/:monthStart/review` in one transaction: lock the budget and month, compare the dashboard tag and the next month's revision with what the couple saw, create the next month if there are adjustments and it has no lines, apply each adjustment, close, record the review.
- `TransactionRunner.run` joins an open transaction (`CreateMonth` already relies on it), so `CreateMonth`, `Lines.update` and `ChangeMonthStatus` are called as they are. An error in any of them rolls everything back.
- Lock order is budget, then months in ascending order, as in existing writes.
- Adjustable lines: recurring lines the caller may edit, not private. A new total on a custom split keeps the current proportions (`splitByWeights`), equal when all shares are 0.
- The app remembers the dashboard tag from when the review started. The dashboard refreshes every 2 s, so without this a partner's edit during the review would be closed over unseen.
- The unfinished review is kept in the persisted query cache, which is already erased at sign-out.
- **Alternatives considered**: Several calls from the app (not all-or-nothing); storing drafts on the server (nothing else needs them).

## R6. What the review shows (FR-013, FR-016)

- **Decision**: `reviewSummary` takes the dashboard already on the device and the ids of private lines, and removes every private envelope and transaction, the caller's included.

## R7. Nudges (FR-026–FR-028)

- **Decision**: Hourly job, minute 10, under an advisory lock like the recurring job. `chooseNudge` is a pure function. `nudge_log` has (user, local day) as its key and is written before sending, so a crash or a second instance can never send twice.
- The local time comes from the member's most recently registered device; the hour can be 9 to 20. A missed run is not caught up.
- Viewers get none: they cannot act. A recap sent the same day blocks the nudge.
- The number shown is the dashboard's `payment_missing` alerts for that member, already without others' private lines.
- **Alternatives considered**: Notifications scheduled on the phone: they cannot know that the partner already checked in.

## R8. Preferences (FR-025)

- **Decision**: One row per membership with a column per feature shipped. Release 1: streak, badges, nudges and hour. No row means the defaults: everything visible, nudges off.

## R9. Alternative app icon (FR-023)

- **Decision**: `expo-alternate-app-icons` 11 (config plugin, MIT, no install script). Expo SDK 58 has no option of its own; this package was released in October 2026 and accepts `expo >= 53`.
- It is native code, so the option only appears in a **new development build**. It is loaded lazily: an older build hides the switch instead of crashing.
- **Not verified**: the change on a real phone, and how Android and iOS announce it.

## R10. Artwork

- **Decision**: the drawings stay as SVG in `mobile/assets/mascot/`; `node scripts/build-mascot.js` turns them into `src/features/mascot/art.ts`, drawn with `react-native-svg`. No Metro transformer, Lottie or Rive.
- Each pose is cut into slices so the tail and eyes move on their own, with React Native's own `Animated`. Movement lasts under 5 seconds, never loops, and is off with reduced motion.
- Bandana, winter coat and hat are in the SVG files but left out of `art.ts` until release 3.

## R12. Goals follow a line's series

- **Decision**: a table `goal_line (budget_id, series_id) → goal_id` instead of the planned `budget_line.goal_id`. A recurring line keeps its series from month to month, so nothing has to be carried when a month is copied (FR-030), and the primary key allows one goal per line.
- Months in which the line is private never count, and a line now private is no longer listed, even for its owner: the jar would reveal it (FR-048).

## R13. Celebrations

- **Decision**: worked out on read; only "seen by this member" is stored, by key (`month:<id>`, `streak:<first day>`, `goal:<id>:<percent>`). The planned `goal_milestone` table is not needed.
- A closed month is news for 7 days, and only for who was already a member. A goal does not celebrate what its starting amount had already reached.
