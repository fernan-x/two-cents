# Data Model: Cooperative Gamification

Decisions: [research.md](research.md).

## Database — migration `0009_habits.sql` (release 1)

### `nothing_spent_day` (new)

| Column | Type | Rules |
|---|---|---|
| `budget_id` | uuid | FK `budget`, cascade; PK part |
| `day` | date | PK part; in the budget's time zone |
| `confirmed_at` | timestamptz | not null |

No member id, on purpose (FR-001).

### `month_review` (new)

| Column | Type | Rules |
|---|---|---|
| `month_id` | uuid | PK, FK `budget_month`, cascade |
| `completed_at` | timestamptz | not null; first completion |

The month's badge exists while this row exists **and** the month is Closed.

### `habit_preference` (new)

| Column | Type | Rules |
|---|---|---|
| `membership_id` | uuid | PK, FK `membership`, cascade |
| `streak` | boolean | not null; default true |
| `badges` | boolean | not null; default true |
| `nudges` | boolean | not null; default false |
| `nudge_hour` | smallint | not null; 9–20; default 19 |
| `updated_at` | timestamptz | not null |

### `nudge_log` (new)

| Column | Type | Rules |
|---|---|---|
| `user_id` | uuid | FK `users`, cascade; PK part |
| `sent_on` | date | PK part; the member's local day |
| `budget_id` | uuid | FK `budget`, cascade |
| `kind` | text | `review` or `check_in` |
| `month_id` | uuid | FK `budget_month`, cascade; only for `review` |

### Changed

- `push_device + time_zone text null`
- `month_change`: index on `entity_id`, to find when a deleted transaction was created
- `budget + habits_since timestamptz null`; data step: `UPDATE budget SET habits_since = now()`

No enum changes. New data is added to the GDPR export and erased with the budget, membership or user.

## Derived (shared, `domain/habits`)

- **CheckIn day**: from a transaction or a confirmation (R2)
- **Streak**: `current`, `best`, `checkedInToday`, `passUsedOn` (this week)
- **Review summary**: `wentWell`, `drifted`, private total

## Review states

Not available → *available* (Active, from 3 days before its end) → completed (Closed, badge). Reopening hides the badge until the month is closed again, either way.

## Release 2 (migration `0010_mascot_goals.sql`)

- **`mascot`**: `budget_id` PK, `name` (null = unnamed), `collar`, `updated_at`. Mood and coat are derived
- **`habit_preference.mascot`**: on by default
- **`savings_goal`**: `name`, `target_minor` > 0, `target_date`, `starting_minor` ≥ 0, `archived_at`, `version`. The saved amount is never stored
- **`goal_line`**: PK (`budget_id`, `series_id`), `goal_id` (R12)
- **`goal_change`**: who, when, `action`, `changes`; kept after the goal is deleted
- **`celebration_seen`**: PK (`membership_id`, `key`) (R13)

## Later releases

- **Release 3**: `challenge`, `challenge_tick`. Bones, badges and the year in review add no table
