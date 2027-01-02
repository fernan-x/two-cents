# Data Model: Edit Incomes and Expenses for Everyone

No table, column or enum changes.

## Existing fields used

| Entity | Table | Whose it is | Who changed it |
|---|---|---|---|
| Income | `income_line` | `membership_id` | `created_by`, `updated_by` |
| Personal line | `budget_line` | `owner_membership_id`, `is_private` | `created_by`, `updated_by` |
| Transaction | `txn` | owner of its personal line | `created_by`, `updated_by` |
| Recurring expense | `recurring_txn_rule` | owner of its series, in the latest month | `created_by`, `updated_by` |
| Change record | `month_change` | `owner_membership_id` | `actor_membership_id` |

## Who may change an item

| Item | Owner of the item | Other editor | Viewer |
|---|---|---|---|
| Income | yes | yes | no |
| Personal line, not private | yes | yes | no |
| Private line, and its transactions and recurring expenses | yes | no, hidden | no, hidden |
| Shared line | yes | yes | no |
| Item of a former member | no | no | no |

A closed month refuses everyone.

## Rules

- **Creating**: the person is the caller by default, must contribute to the month and be a current member.
- **Updating**: an income's `membership_id` never changes. A personal line's `owner_membership_id` never changes while it stays personal. A shared line may become anyone's personal line; a personal line may become shared.
- **Private**: only the owner may set `is_private` to true. It stays false on shared lines.
- **First income**: `is_primary` is true for the first income of that person in the month, whoever adds it.
- **Several parts**: a transaction may use several people's lines; each must be allowed. If one is another person's private line, the whole transaction is hidden and unchangeable, as today.
- **Change record**: for a transaction, the owner is the private line's owner if there is one, else its first personal line's owner.

## Data correction

`0012_private_rule_history.sql` sets `is_private` and `owner_membership_id` on `month_change` rows with entity `recurring_rule` when the rule's series is private in its latest month. The series comes from the rule, or from the recorded `seriesId` change if the rule was deleted. Running it twice changes nothing more.
