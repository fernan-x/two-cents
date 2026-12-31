# Research: Monthly Dashboard

Spec: [spec.md](spec.md). Earlier decisions are cited as "003 R4", "004 R3".

## R1. One calculation module, used on both sides (FR-006, SC-003)

- **Decision**: New pure module `packages/shared/src/domain/dashboard/`, written test-first. `computeDashboard(input)` builds on `computeMonthSummary` (003), `computeTracking` and `computeBalances` (004). The backend is the source of truth; the app calls the same function only while transactions wait to sync.
- **Formulas**:
  - *Projected left over* = counted income − Σ lines max(planned, actual ?? 0) − unassigned. Closed: counted income − Σ (actual ?? planned) − unassigned.
  - *Personal spending* = actual of the member's personal **expense** lines + unassigned parts they paid with `isShared = false`.
  - *Saved so far* = actual of savings lines; a shared line's actual is divided with `splitByWeights` on planned shares, sign restored, equally when all shares are 0 (same rule as balances).
  - *Unplanned share* = `permille(Σ amounts with isPlanned = false, Σ all amounts)`; null when the total is ≤ 0.
  - *Category totals* = Σ per `categoryId`, plus `uncategorized`, `unassigned` and `private` rows. They add up to the month totals.
- **Rationale**: Principle II; the same input gives the same cents everywhere.
- **Alternatives considered**: SQL aggregates (a second implementation of the maths); composing figures in the app only (cannot see private lines, R2).

## R2. Private lines in projected figures (FR-033)

- **Decision**: The server computes household figures on complete data. For each other member, it sends one private aggregate holding `planned`, `actual`, `projected`, `saved`, `expenseActual`, `spentAll`, `unplanned`, `lineCount` and `notTrackedCount`. The app feeds these to `computeDashboard` when it recomputes offline.
- **Rationale**: max(planned, actual) per line cannot be derived from summed planned and actual. With 003/004 aggregates alone, partners would see different projections.
- **Consequence**: Aggregates reveal totals only, never a label, category or alert. A member with a single private line has that line's amount visible as a total, which 003 FR-019 already accepts.
- **Alternatives considered**: hiding private spending from the projection (wrong household total).

## R3. API shape

- **Decision**: One `GET …/months/:start/dashboard` returns every figure for "Us" and for each member, so switching view needs no request. Trends are a separate `GET …/dashboard/trends`.
- The payload holds ids, amounts and line labels. Names and categories come from the budget detail and categories queries.
- A month that does not exist answers `200 { state: 'no_plan' }`, not 404: it is a normal state of the home screen.
- A month can exist without a plan: 002's income screen creates one. It answers `ready` with `planInvite` set, so incomes and transactions stay visible beside the invitation. The 003 create endpoint already fills such a month (003 R14).
- **Alternatives considered**: assembling from `MonthDetail` + `TrackingView` + the list (three requests, no private projection, no alerts); extending `TrackingView` (heavier for the 2 s poll of another screen).

## R4. Freshness and cache tags (FR-031, SC-006)

- **Decision**: Poll every 2 s while focused, with `ETag`, as in 003 R4. The tag combines: month revision, previous month revision, latest change and count of recurring rules, the budget's local date, and the caller's membership id.
- **Rationale**: Month revision alone would answer `304` for stale alerts. "Expected but not recorded" depends on today, last month's transactions and the rules, none of which bump this month's revision.
- Trends are tagged with the revisions of the months in range and the local date. They are fetched on focus and when the dashboard's tag changes, not polled.
- **Alternatives considered**: hashing the response (computes the whole dashboard on every poll); realtime sockets (new infrastructure, rejected in 003).

## R5. Showing figures in under 1 second (SC-001)

Two things in the current app prevent this:

1. `bootstrapSession` awaits `POST /auth/refresh` then `GET /me` before the splash screen hides. When it returns `offline`, `_layout.tsx` dispatches `signedOut`, so an offline cold start shows the sign-in screen.
2. Only 004 queries are saved on the device; `AppHome` waits for the budget list.

- **Decision**:
  - Save `Me` in secure storage. With a refresh token and a saved `Me`, start signed in at once (app lock still applies) and refresh in the background. A `SESSION_ENDED` answer still signs out and erases data. A network failure keeps the session.
  - API calls made before the refresh completes wait for the single in-flight refresh instead of sending a request without a token.
  - Save, in the existing persisted cache: budget list, budget detail, categories, current `MonthDetail`, dashboard and trends.
  - The splash screen hides once the cache is restored, so the first frame has figures.
- **Rationale**: Without this, SC-001 depends on two network round trips. It also makes 004's offline recording reachable after a restart.
- **Risk**: A removed member could see saved figures until the first answer. `useBudgetAccess` then erases them, as today. The offline case is accepted, as in 004.

## R6. Saved cache across app updates

- **Finding**: The persister's `buster` is the app version. A different version **discards the whole saved cache, including transactions waiting to sync**. The first release that changes the version would lose them, against 004 FR-016.
- **Decision**: Fix `buster` to the constant `'1.0.0'`, the value already on devices, so this release restores existing data. Shape changes are handled by a version inside each query key (`['budgets', id, 'dashboard', 1, …]`), so old data is ignored rather than misread. Keep the storage key unchanged.
- The 7-day `maxAge` has the same effect on a device unopened for a week. Raise it to 1 year for the store, and drop *queries* older than 7 days on restore.
- **Alternatives considered**: a second persister for the dashboard (does not fix the loss, and two stores to erase).

## R7. Alerts (FR-014–FR-017)

- **Decision**: `computeAlerts` returns every alert, sorted by the spec's order, then amount descending, then id for stability. The app shows 3 and "N more".
- *Expected payments* are resolved by the server as `{ lineId, expectedOn }`: the active rule's `occurrenceDate`, else the day of the line's first transaction last month, moved to this period and clamped to its last day. An alert exists when today > `expectedOn` + 3 days and the line has no transaction.
- Matching last month's line uses `seriesId`. Envelopes without a rule are excluded.
- Private envelopes and payments raise alerts only for their owner.
- Closed months keep only balance alerts; settlements remain possible there (004 R5).
- **Alternatives considered**: storing alerts (would need invalidation; the spec says they disappear with their cause).

## R8. "Transfer done" (FR-012, FR-013)

- **Decision**: Table `member_transfer (month_id, membership_id, amount_minor, marked_at)`. Tick is `PUT`, untick is `DELETE`, both on `…/transfers/me`, through `MonthWriter` (lock, closed check, revision, history).
- `PUT` carries the amount seen by the member; the server answers `409 STALE_STATE` if the planned transfer has changed, so nobody confirms an amount they did not see.
- **History**: recorded as entity `month`, action `updated`, field `transferDone`. New enum values would make older app builds fail to parse the history (Principle VII).
- A second `PUT` updates the amount, for a member who transferred the difference.
- **Alternatives considered**: a column on income lines or memberships (wrong owner); a transaction (would count as spending).

## R9. Recap notification (FR-029, FR-030)

- **Decision**: `recap_preference (membership_id, enabled)` and `budget_month.recap_queued_at`. In the closing transaction, if `recap_queued_at` is null, set it and publish `month.closed` to the outbox with the current members who turned the recap on. The existing notification handler sends the push.
- The migration fills `recap_queued_at` for months already closed, and import sets it on months created as Closed. Reopening and closing those sends nothing.
- Text: title "Novembre 2026 est clôturé", body "Voir le récap". Data: `/budgets/:id?month=2026-11-01`. No amounts and no counts.
- Turning the recap on asks for notification permission if needed; a refusal is explained and the setting stays off.
- **Alternatives considered**: a scheduled job (closing is a user action, nothing to schedule).

## R10. Charts (FR-034)

- **Decision**: Small components on the installed `react-native-svg` and views: progress bar, paired bars, 6-month bars. Each is one accessible element whose label states its values; the same values are written as text next to it.
- **Alternatives considered**: a chart library (new dependency for three simple shapes, uneven accessibility).

## R11. Sharing (FR-027, FR-028)

- **Decision**: One `SummaryCard` layout, shown as the preview, captured to PNG with `react-native-view-shot`, shared with `expo-sharing` (installed). The PDF is that PNG on one page through `expo-print`, inlined as base64.
- Checked in the Expo 58 docs: `react-native-view-shot` 6.1.1 and `expo-print` ~58.0.9 are the recommended versions, and both need a new development build. The docs note that local asset URLs do not work when printing HTML on iOS, hence base64. Install with `npx expo install`.
- `forSharing(view)` in the shared module replaces the sharer's own private lines with their "Private" amount before rendering, so the layout never receives their labels.
- Files are written to the cache folder and deleted after the share sheet closes.
- **Known limit**: PDF text cannot be selected or read by a screen reader. The preview screen has a full text alternative.
- **Alternatives considered**: a PDF from its own HTML layout (selectable text, but a second layout to keep identical); generating on the server (sends rendered financial data around for no gain).

## R12. Breakdowns (FR-011, SC-004)

- **Decision**: `figureBreakdown(figure, …)` in the shared module returns the rows behind a figure and their total. A sheet shows them from data already on the device. Figures that already have a screen (envelope, transaction list, balance) open it.
- Property tests assert total = figure for every figure kind.
- **Alternatives considered**: one endpoint per figure (network wait on each tap).

## R13. Trends (FR-024)

- **Decision**: Up to 6 months ending with the one shown, computed with the same functions. Category changes compare with the previous month; for the month in progress, transactions are limited to the same number of elapsed days on both sides.
- Categories with nothing in the comparison period are marked `new`; ranking is by absolute amount. Others' private lines are excluded.

## R14. Navigation

- **Decision**: The dashboard replaces the content of `budgets/[budgetId]/index.tsx`; `?month=` selects a past month on the same screen. Members, recurring payments, settings, account and all months move to a header menu. The missing-income reminder stays.
- "+" is already drawn by the budget layout, outside the screen, so it does not wait for figures (FR-005).
