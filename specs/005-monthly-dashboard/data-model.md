# Data Model: Monthly Dashboard

Decisions: [research.md](research.md). Amounts are `bigint` minor units in the budget's currency.

## Database — migration `0008_dashboard.sql`

### `member_transfer` (new)

| Column | Type | Rules |
|---|---|---|
| `month_id` | uuid | FK `budget_month`, cascade; PK part |
| `membership_id` | uuid | FK `membership`, cascade; PK part |
| `amount_minor` | bigint | ≥ 0; the planned transfer when ticked |
| `marked_at` | timestamptz | not null |

A row means "done"; no row means "not done". Written only by its member, while the month is not Closed.

### `recap_preference` (new)

| Column | Type | Rules |
|---|---|---|
| `membership_id` | uuid | PK, FK `membership`, cascade |
| `enabled` | boolean | not null; no row means off |
| `updated_at` | timestamptz | not null |

### `budget_month` (changed)

- `+ recap_queued_at timestamptz null`: set once, at the first close.
- Data step: `UPDATE budget_month SET recap_queued_at = coalesce(closed_at, now()) WHERE status = 'closed'`.
- Import sets it on months created as Closed.

No enum changes (research R8). Both new tables and their values are added to the GDPR export.

## Transfer states

| State | Condition | Shown as |
|---|---|---|
| Not done | no row | amount to transfer |
| Done | row, amount = planned | "done" and date |
| Done, more to transfer | row, amount < planned | difference still to transfer |
| Done, too much | row, amount > planned | difference transferred in excess |

`PUT` moves any state to Done with the current amount; `DELETE` moves to Not done.

## Shared domain types — `packages/shared/src/domain/dashboard/`

```ts
interface DashLine extends TrackLine {
  label: string;
  seriesId: string;
  kind: 'expense' | 'savings';
  categoryId: string | null;
}

/** Another member's private lines, summed (research R2). */
interface PrivateFigures {
  membershipId: string;
  planned: bigint;
  actual: bigint | null;       // null = none tracked
  projected: bigint;
  saved: bigint;               // actual on savings lines
  plannedSavings: bigint;
  expenseActual: bigint;
  spentAll: bigint;            // Σ transaction parts, for the unplanned share
  unplanned: bigint;
  plannedTracked: bigint;      // planned of its tracked lines, for the group difference
  lineCount: number;
  notTrackedCount: number;
  savingsNotTrackedCount: number;
  /** Parts of a hidden split transaction that are not on a private line: they still count in visible totals. */
  otherParts: { lineId: string | null; amount: bigint; personalOf: string | null }[];
}

interface DashboardInput {
  status: 'draft' | 'active' | 'closed';
  today: LocalDate;
  members: PlanMember[];
  incomes: DashIncome[];       // PlanIncome + id, label
  lines: DashLine[];           // those the viewer may see
  privates: PrivateFigures[];  // the others, summed by hidePrivate()
  txns: DashTx[];              // Tx + label
  balances: Balance[];
  transfers: { membershipId: string; amount: bigint; markedAt: string }[];
  expected: { lineId: string; expectedOn: LocalDate }[];
}

type Alert =
  | { type: 'negative_plan'; membershipId: string; amount: bigint }
  | { type: 'envelope_over'; lineId: string; amount: bigint; permille: number }
  | { type: 'payment_missing'; lineId: string; amount: bigint; expectedOn: LocalDate }
  | { type: 'unplanned_high'; amount: bigint; permille: number }
  | { type: 'envelope_warning'; lineId: string; amount: bigint; permille: number }
  | { type: 'balance'; from: string; to: string; amount: bigint };
```

| Function | Returns |
|---|---|
| `hidePrivate(input, viewer)` | the input as `viewer` may see it; `null` hides everyone's private lines |
| `computeDashboard(input)` | every figure of the view |
| `computeAlerts(...)` | sorted alerts (R7) |
| `expectedPayments(...)` | expected days from rules and last month |
| `computeTrends(months, today, viewer)` | series and category changes (R13) |
| `figureBreakdown(figure, ...)` | rows and total behind a figure (R12) |
| `forSharing(input)` | figures, groups and envelopes recomputed without any private line (R11) |

## Rules

- `household.projected` = Σ over lines + privates, per R1; identical for every viewer.
- Σ groups planned = Σ categories planned = household planned. Σ categories actual (all rows) = month actual.
- `amount` in `negative_plan` is the overrun, positive.
- `unplanned_high`: unplanned × 10 > counted income, and counted income > 0. Exactly 10% raises nothing.
- Envelope thresholds come from `envelopeState` (004), unchanged.
- Envelopes within budget (recap line on Closed months) = envelopes whose level is not `over`, counted over those visible to the viewer.
- Expected day clamps to the period's last day; the alert starts on day + 4.
- A member's recent transactions = those they paid, or on their personal lines.

## On the device

| Data | Where | Erased |
|---|---|---|
| Budget list and detail, categories, current month, dashboard, trends | existing persisted cache | sign-out, account deletion; per budget on loss of access |
| `Me` | secure storage | sign-out, session ended |
| Shared PNG / PDF | cache folder | after sharing |
