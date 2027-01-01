# Data Model: Two Cents on the Web

No new household data. Decisions: [research.md](research.md).

## Server: migration `0011_web.sql`

### `push_device` (changed)

| Column | Change | Rule |
|---|---|---|
| `expo_push_token` | becomes nullable, stays unique | phones only |
| `web_endpoint` | new, text, nullable, unique | `https` address of a known push service (R12) |
| `web_p256dh`, `web_auth` | new, text, nullable | set together with `web_endpoint` |
| `platform` | enum gains `web` | |

- Check: exactly one of `expo_push_token` and `web_endpoint` is set; the two keys are set if and only if `web_endpoint` is.
- The check must not mention the new enum value: PostgreSQL cannot use it in the transaction that adds it.
- Unchanged: one device per session, deleted with it.

### Apple identity and pending account link (both changed)

| Column | Change | Rule |
|---|---|---|
| `apple_client_id` (on both tables that store an Apple token) | new, text, nullable | client that obtained the stored Apple token; null means the phone app's bundle id |

### `session` (unchanged)

- `device_platform` already accepts `web`; `device_name` is built by the browser, e.g. "Safari sur iPhone".
- `last_used_at` is only set when a session opens or rotates, so it is also the time of the last rotation used by the grace rule (R6).

**Refresh, for a `web` session**

| Token presented | Time since rotation | Result |
|---|---|---|
| current | any, within 90 days | rotate |
| previous | ≤ 60 s | rotate again; the presented token stays "previous" |
| previous | > 60 s | session ended, `reuse_detected` |
| unknown | | session ended, `expired` |

For `ios` and `android` sessions, a previous token always ends the session, as today.

## Browser: IndexedDB `two-cents`, version 1

### `app` (key-value)

| Key | Content |
|---|---|
| `me` | profile, to open at once and offline |
| `signOutPending` | present when a sign-out must still reach the server (R6) |
| `pendingInvite` | invitation code opened while signed out |
| `shortcuts` | whether single-key shortcuts are on |
| `notifiedMember` | id of the member who accepted notifications in this browser; another member is never subscribed in their place |

No token is ever stored here.

### `queries`

Saved figures, one record per query: `key`, `budgetId` (or null), `data`, `updatedAt`. Same queries as the phone; not shown after 7 days. Indexed by `budgetId` for erasure on loss of access.

### `outbox`

| Field | Rule |
|---|---|
| `seq` | increasing number, primary key; sending order |
| `format` | record format, 1 at first (R9) |
| `userId` | sent only for the signed-in member |
| `budgetId` | indexed |
| `scope` | transaction id, or budget and day for "nothing spent" |
| `kind` | `create`, `patch`, `delete`, `receipt`, `paidAsPlanned`, `nothingSpent` |
| `payload` | the request body; receipts as JPEG bytes (some browsers cannot store a Blob in private windows) |
| `state` | see below |
| `attempts`, `error` | number of failures; the refusal's code, status and details |

**States**

```text
waiting ──sent──▶ (deleted)
   │ ▲
   │ └── retry or corrected by the member ──┐
   └── refused by the server (4xx) ──▶ refused ──discarded by the member──▶ (deleted)
```

- Records of one scope are sent in `seq` order. A refused record blocks its own scope only.
- A network or server failure leaves the record `waiting`.
- Session ended by the server: records are kept for the same `userId`; they are erased by an explicit sign-out after the warning (FR-042), by account deletion, or when another member signs in after a warning.

> This is FR-032: saved figures are erased when a session ends, but unsent expenses stay until the same member signs in again. Losing them silently would break spec 004 FR-016.

### Erasure

| Event | `app` | `queries` | `outbox` |
|---|---|---|---|
| Sign-out, account deletion | all | all | all |
| Session ended by the server | `me` | all | kept |
| Loss of access to a budget | | that budget | that budget, after telling the member |
