# REST API Contract: Monthly Dashboard

Source of truth at implementation time: Zod schemas in `packages/shared/src/contracts/dashboard.ts` (Principle VII). Base path `/v1`. Auth, error envelope and common errors as in [004 rest-api.md](../../004-transaction-tracking/contracts/rest-api.md). All changes are additive.

Every route is added to the route-coverage authz test: a non-member gets 404, a Viewer write gets 403.

**New error**: `403 NOT_CONTRIBUTING`, when the caller does not contribute to that month. Reused: `404 MONTH_NOT_FOUND`, `409 MONTH_CLOSED`, `409 STALE_STATE`.

## `GET /budgets/:budgetId/months/:monthStart/dashboard`

Permission `transactions.read`. `monthStart` must be the start of a budget period, else `404 MONTH_NOT_FOUND`. Supports `If-None-Match` → `304` (research R4).

```ts
type DashboardResponse = NoPlan | Dashboard;

type PlanInvite = { copyFrom: LocalDate | null; canCreate: boolean };

type NoPlan = {
  state: 'no_plan';
  monthStart: LocalDate; monthEnd: LocalDate;
  tag: string;
  invite: PlanInvite;            // copyFrom = most recent earlier month with lines
};

type Dashboard = {
  state: 'ready';
  monthStart: LocalDate; monthEnd: LocalDate;
  status: 'draft' | 'active' | 'closed';
  tag: string;                   // same value as the ETag
  asOf: LocalDate;               // the budget's local date
  currency: string;
  planInvite: PlanInvite | null; // set when the month exists without lines
  household: {
    countedIncomeMinor: AmountMinor; otherIncomeMinor: AmountMinor;
    plannedMinor: AmountMinor;
    spentMinor: SignedAmountMinor;      // savings included; their part is savedMinor
    notTrackedCount: number;
    leftOverMinor: SignedAmountMinor;   // final when status = closed
    plannedSavingsMinor: AmountMinor; plannedSavingsPermille: number | null;
    savedMinor: SignedAmountMinor; savedPermille: number | null;
    savingsNotTrackedCount: number;
  };
  members: Array<{
    membershipId: string;
    countedIncomeMinor: AmountMinor;
    whatsLeftMinor: SignedAmountMinor; overrun: boolean;
    transfer: { plannedMinor: AmountMinor; doneMinor: AmountMinor | null; doneAt: string | null };
    personalSpentMinor: SignedAmountMinor;
    plannedSavingsMinor: AmountMinor; savedMinor: SignedAmountMinor; savingsNotTrackedCount: number;
    recent: RecentTxn[];         // max 5
  }>;
  alerts: Alert[];               // all, sorted; amounts as strings
  envelopes: Array<{ lineId: string; label: string; plannedMinor: AmountMinor } & Omit<EnvelopeView, 'subItems'>>;
  envelopesWithinBudget: number;
  groups: Array<{ group: Group; totals: TotalsView }>;
  categories: Array<{
    kind: 'category' | 'uncategorized' | 'unassigned' | 'private';
    categoryId: string | null;
    plannedMinor: AmountMinor; actualMinor: SignedAmountMinor; notTrackedCount: number;
  }>;
  unplanned: { amountMinor: SignedAmountMinor; permille: number | null; top: RecentTxn[] };  // max 3
  recent: RecentTxn[];           // max 5
  privates: PrivateFiguresView[];                               // other members only
  expected: Array<{ lineId: string; expectedOn: LocalDate }>;   // for offline recomputation
};

type RecentTxn = { id: string; date: LocalDate; label: string; amountMinor: SignedAmountMinor; payer: Payer; lineId: string | null };
```

Other members' private lines and transactions appear only in totals and `privates`. They are absent from `alerts`, `envelopes`, `unplanned.top`, `recent` and `expected`.

## `GET /budgets/:budgetId/months/:monthStart/dashboard/trends`

Permission `transactions.read`; `If-None-Match` supported. `404 MONTH_NOT_FOUND` when the month does not exist.

```ts
type Trends = {
  tag: string;
  months: Array<{                 // oldest first, max 6
    monthStart: LocalDate; monthEnd: LocalDate; status: MonthStatus;
    plannedMinor: AmountMinor; spentMinor: SignedAmountMinor;
    countedIncomeMinor: AmountMinor; savedMinor: SignedAmountMinor;
  }>;
  changes: Array<{                // max 3
    categoryId: string;
    currentMinor: SignedAmountMinor; previousMinor: SignedAmountMinor;
    permille: number | null;      // null = new
  }>;
  comparedDays: number | null;    // elapsed days compared; null = full months
};
```

## `PUT /budgets/:budgetId/months/:monthStart/transfers/me`

Permission `entries.write`. Body `{ amountMinor: AmountMinor }`: the planned transfer the member saw. → `200 { doneMinor, doneAt }`. Repeating it updates the amount and date.

Errors: `403 NOT_CONTRIBUTING`, `409 STALE_STATE` (planned transfer changed), `409 MONTH_CLOSED`.

## `DELETE /budgets/:budgetId/months/:monthStart/transfers/me`

Permission `entries.write`. → `204`, also when not ticked (no history entry then). Errors: `403 NOT_CONTRIBUTING`, `409 MONTH_CLOSED`.

## `GET` and `PUT /budgets/:budgetId/recap-preference`

Permission `budget.read`; always the caller's own, Viewers included. Body and response `{ enabled: boolean }`. This is the one write a Viewer may make here: it changes only their own notifications.

## Existing endpoints used unchanged

- `POST /budgets/:budgetId/months` creates the month. Source is `{ kind: 'month', monthStart: copyFrom, includeOneOff: false }`, because the latest month may not be the immediately previous one. `409 MONTH_EXISTS` means the partner was faster: the app reloads.
- `POST …/settlements` settles a balance.

## Outbox and push

`month.closed`: `{ budgetId, monthStart, monthEnd, recipientUserIds }` (`monthEnd` is needed to name the month when it does not start on the 1st).

| Push | Text | Opens |
|---|---|---|
| Title | "Novembre 2026 est clôturé" | `/budgets/:budgetId?month=2026-11-01` |
| Body | "Voir le récap" | |
