# API Changes

Addresses are under `/v1/budgets/:budgetId`. Everything not listed is unchanged. Requests from older apps stay valid and keep their meaning.

## Incomes

| Request | Change |
|---|---|
| `POST /months/:monthStart/incomes` | optional `membershipId` (uuid), default: the caller |
| `POST /months/:monthStart/incomes/confirm` | optional body `{ membershipId }`, default: the caller |
| `PATCH`, `DELETE /months/:monthStart/incomes/:incomeId` | accepted for any current contributing person |

Errors: `NOT_INCOME_OWNER` (403) for a former member; `INVALID_MONTH` for someone who does not contribute to the month or is not in this budget.

## Planned lines

| Request | Change |
|---|---|
| `POST /months/:monthStart/lines` | `ownerMembershipId` may be another person |
| `PATCH`, `DELETE /months/:monthStart/lines/:lineId` | accepted on other people's lines that are not private |
| Reorder | `ownerMembershipId` may be another person; `lineIds` lists the lines the caller can see |

| Error | When |
|---|---|
| `NOT_LINE_OWNER` (403) | `isPrivate: true` for someone else; a former member's line; moving a personal line to another person |
| `NOT_FOUND` (404) | another person's private line |
| `STALE_STATE` | as today; for a reorder, `current` lists visible ids only |

## Transactions and recurring expenses

- Creating, changing, deleting and "paid as planned" are accepted on other people's lines that are not private. Otherwise `NOT_LINE_OWNER` (403).
- `GET /recurring-transactions` leaves out rules on another person's private line. `PATCH` and `DELETE` on them answer `NOT_FOUND`.
- Month review adjustments follow the rule for planned lines.

## Responses

- `editable`, on incomes and lines of a month, is true for every editor under the rule above.
- `ChangeView.owner`: person concerned, nullable, default null. Null for shared items and for entries hidden from the reader.
- `GoalLine.editable` (goals) still means "mine or shared".
