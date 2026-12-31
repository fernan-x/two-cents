# REST API Contract: Cooperative Gamification (release 1)

Source of truth: Zod schemas in `packages/shared/src/contracts/habits.ts`. Base path `/v1`. Auth, error envelope and common errors as in [005 rest-api.md](../../005-monthly-dashboard/contracts/rest-api.md). All changes are additive. A non-member gets 404 everywhere.

**New error**: `409 REVIEW_NOT_AVAILABLE`, when the month is not Active or ends in more than 3 days.

## `GET /budgets/:budgetId/habits`

Permission `budget.read`.

```ts
type HabitsView = {
  today: LocalDate;                    // in the budget's time zone
  streak: { current: number; best: number; checkedInToday: boolean; passUsedOn: LocalDate | null };
  correctableDay: LocalDate | null;    // FR-010
  review: { monthStart: LocalDate; monthEnd: LocalDate } | null;  // oldest month ready for review
  reviewedMonths: LocalDate[];         // months holding their badge, newest first
  preferences: HabitPreferences;       // the caller's own
};
type HabitPreferences = { streak: boolean; badges: boolean; nudges: boolean; nudgeHour: number };
```

Identical for every member except `preferences`.

## `PUT /budgets/:budgetId/check-ins/:day`

Permission `entries.write`. No body. Confirms "nothing spent" and answers `HabitsView`. Idempotent; does nothing when the day already has a transaction. A future day gives `400 VALIDATION_FAILED`.

## `PUT /budgets/:budgetId/habit-preferences`

Permission `budget.read`: the caller's own settings, Viewers included. Body and answer: `HabitPreferences`; `nudgeHour` 9–20.

## `POST /budgets/:budgetId/months/:monthStart/review`

Permission `months.close`. Applies everything or nothing. Answers `HabitsView`.

```ts
type CompleteReviewRequest = {
  tag: string;                    // the dashboard tag the couple saw
  nextRevision: string | null;    // the next month's revision; null = did not exist
  adjustments: Array<{ seriesId: string; totalMinor: AmountMinor; scope: Scope }>;  // max 80, one per line
};
```

- `409 STALE_STATE`: the month or the next one changed meanwhile
- `409 REVIEW_NOT_AVAILABLE`, `409 MONTH_CLOSED` (this month or, with adjustments, the next)
- `404 NOT_FOUND`: unknown or private line; `403 NOT_LINE_OWNER`: someone else's personal line

## `PUT /me/push-devices` (changed)

Optional `timeZone` (IANA name).

## Push

Title `Two Cents`. Data: `/budgets/:id`. Body, never an amount, label or name:

- review: `🐾 Le bilan du mois vous attend`
- check-in: `🐾 2 transactions à noter aujourd’hui`, or `🐾 Une dépense à noter, ou rien aujourd’hui ?`
