---

description: "Task list for 005-monthly-dashboard"
---

# Tasks: Monthly Dashboard

**Input**: Design documents from `/specs/005-monthly-dashboard/`: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/rest-api.md](./contracts/rest-api.md), [quickstart.md](./quickstart.md)

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/

**Tests**: Included. The spec requires recomputation tests (SC-003, SC-004) and a privacy check (SC-009). The constitution requires domain functions written test-first (Principle II) and a non-member refusal test on every budget route (Principle III). Write each test first and see it fail.

**Organization**: Tasks are grouped by user story (US1–US9 from spec.md).

**Reused, not rebuilt**: `computeMonthSummary`, `savingsRatePermille`, `splitByWeights`, `monthLabelFor` (`packages/shared/src/domain/planning/`); `computeTracking`, `computeBalances`, `envelopeState`, `permille`, `occurrenceDate` (`packages/shared/src/domain/tracking/`); `MonthWriter`, `TrackingViews`, `BudgetAccess`, `BudgetNotificationsHandler` (backend); `useMonth`, `useMonthTransactions`, `BalanceCard`, `Amount`, `components/ui.tsx` (mobile).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on an incomplete task)
- **[Story]**: The user story the task belongs to
- R1–R14 refer to research.md

## Path Conventions

- Shared: `packages/shared/src/domain/dashboard/`, `packages/shared/src/contracts/dashboard.ts`; tests in `packages/shared/test/dashboard/`
- Backend: new module `backend/src/dashboard/`, same layers and import rules as `backend/src/tracking/`; e2e in `backend/test/dashboard/`
- Mobile: feature code in `mobile/src/features/dashboard/`, tests colocated. Below, `[budgetId]/` means `mobile/src/app/(app)/budgets/[budgetId]/`
- Read the Expo SDK 58 docs before using an Expo API; add packages with `npx expo install` (`mobile/AGENTS.md`)
- Money is `bigint` in code and an integer string on the wire. No amounts or labels in logs, analytics or push. Every UI string goes in `mobile/src/i18n/fr.json` and `mobile/locales/en.json`
- Each story adds its own fields from contracts/rest-api.md to the Zod schema, the computation and the backend view, so the contract is complete after US7

---

## Phase 1: Setup

- [X] T001 Create and switch to the git branch `005-monthly-dashboard` from `main`, carrying the uncommitted `specs/005-monthly-dashboard/` folder
- [X] T002 [P] Create `packages/shared/src/domain/dashboard/index.ts` (exported from `packages/shared/src/domain/index.ts`) and `packages/shared/src/contracts/dashboard.ts` (exported from `packages/shared/src/contracts/index.ts`)
- [X] T003 [P] Create the empty Nest module `backend/src/dashboard/dashboard.module.ts` with `application/`, `infrastructure/` and `presentation/http/`, and register it in `backend/src/app.module.ts`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core figures, schema, and an app that starts from saved data.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

### Startup and saved data (R5, R6)

- [X] T004 [P] Write `mobile/src/features/tracking/persist.test.ts`: a cache saved with buster `'1.0.0'` that holds a paused transaction write is restored when the app version is `1.1.0`; a paused write saved 30 days ago is restored; a query older than 7 days is not; only listed keys are saved; `clearPersistedTracking` removes everything
- [X] T005 [P] Write `mobile/src/auth/bootstrap.test.ts`: with a refresh token and a saved `Me`, the result is `signedIn` before any network answer; a network failure keeps the session; `SESSION_ENDED` signs out and erases the saved `Me` and cache; with no saved `Me`, behaviour is as today except that `offline` never becomes signed out when a refresh token exists; the app lock still applies
- [X] T006 In `mobile/src/features/tracking/persist.ts`, fix `buster` to the constant `'1.0.0'` (the value already on devices) and keep the storage key; set `maxAge` to 1 year and drop queries older than 7 days on restore; save the keys of the budget list, budget detail, `planningKeys.categories`, `planningKeys.month` and `dashboardKeys` in addition to tracking; erase all of them in `clearPersistedTracking`. Update the call in `mobile/src/app/_layout.tsx` (T004 passes)
- [X] T007 Add `getMe`/`setMe`/`clearMe` to `mobile/src/auth/secure-storage.ts` (parsed with the `Me` schema, ignored when invalid), write it on sign-in and on every `meUpdated`, and clear it in `signOutLocally` in `mobile/src/auth/auth-store.tsx`
- [X] T008 In `mobile/src/auth/bootstrap.ts` and `mobile/src/app/_layout.tsx`, start from the saved `Me`, refresh in the background, and handle `offline` without signing out; hide the splash screen once the cache is restored. When offline with no saved `Me`, show a "connection needed" message with retry (T005 passes; depends on T007)
- [X] T009 In `mobile/src/auth/api-client.ts`, make authenticated requests sent before the first refresh completes wait for the single in-flight refresh; extend `mobile/src/auth/api-client.test.ts` to check that no request leaves without a token and that only one refresh is sent (depends on T008)

### Schema

- [X] T010 Add to the Drizzle schema a new file `backend/src/shared-kernel/infrastructure/db/schema/dashboard.ts` (exported from `schema/index.ts`): `member_transfer` (`month_id` FK `budget_month` cascade, `membership_id` FK `membership` cascade, both the PK; `amount_minor` bigint not null, check `>= 0`; `marked_at` timestamptz not null) and `recap_preference` (`membership_id` PK, FK cascade; `enabled` boolean not null; `updated_at` timestamptz not null). Add nullable `recap_queued_at` timestamptz to `budget_month` in `schema/planning.ts`
- [X] T011 Generate `backend/drizzle/0008_dashboard.sql` with `pnpm --filter two-cents-backend db:generate`, then append `UPDATE budget_month SET recap_queued_at = coalesce(closed_at, now()) WHERE status = 'closed'`. Write `backend/test/dashboard/migration.e2e-spec.ts`: closed months are filled, others stay null, no enum changed (depends on T010)

### Core figures (Principle II)

- [X] T012 Write `packages/shared/test/dashboard/figures.spec.ts` with a fixture `packages/shared/test/fixtures/novembre-2026-dashboard.ts`. Cover: Novembre 2026 with 50,00 € unassigned → income 4 990,00 €, planned 4 838,68 €, spent 50,00 €, projected 101,32 €; per line max(planned, actual ?? 0); Closed uses actual ?? planned; refunds and negative actuals; personal spending = own personal **expense** lines + unassigned parts paid by the member with `isShared = false`; savings lines excluded from personal spending; no income
- [X] T013 Write `packages/shared/test/dashboard/figures.property.spec.ts` with fast-check (≥ 1 000 months, 1–6 members, 0–80 lines, 0–300 transactions, refunds, splits, private lines): every figure equals an independent oracle; computing from visible lines + `PrivateFigures` for each viewer gives the same household figures as computing from all lines (R2)
- [X] T014 Implement `packages/shared/src/domain/dashboard/types.ts` (`DashLine`, `PrivateFigures`, `DashboardInput` from data-model.md) and `figures.ts` (`computeFigures`, `privateFigures`), reusing 003/004 functions (T012 and T013 pass)

**Checkpoint**: The app opens offline from saved data, unsent transactions survive an update, and core figures are proven

---

## Phase 3: User Story 1 - See how this month is going on opening the app (Priority: P1) 🎯 MVP

**Goal**: The home screen shows the current month, household and member headline numbers, instantly.

**Independent Test**: Novembre 2026 with one unassigned 50,00 € transaction, opened on 12 November: with no tap, 4 990,00 € / 4 838,68 € / 50,00 € / 101,32 €, Maëlle −6,84 € with a warning, Fabien 158,16 €, 18 days left.

### Tests for User Story 1

- [X] T015 [P] [US1] Write `backend/test/dashboard/us1-dashboard.e2e-spec.ts`: figures of the independent test; both members receive identical household figures with a private line present; the `ETag` returns `304` when nothing changed, and changes after each of: a transaction, a line edit, a change in the previous month, a recurring rule edit, the next local day; an invalid `monthStart` → 404
- [X] T016 [P] [US1] Write `backend/test/dashboard/privacy.e2e-spec.ts`: the other member's JSON contains no label, id or category id of a private line or its transactions; Viewer can read; non-member gets 404. Add the route to `backend/test/authz/budget-route-cases.ts`
- [X] T017 [P] [US1] Write `mobile/src/features/dashboard/dashboard-screen.test.tsx`: saved data renders with no loading state; "Us" shows every member's what's left; switching to a member shows their figures and names the view; negative what's left has icon and text; failed refresh keeps figures and shows the last update time; first opening with no data and no connection shows a message and no zero amounts; one contributing member hides the switch
- [X] T018 [P] [US1] Write `mobile/src/features/dashboard/local-dashboard.test.ts`: with a waiting transaction, figures equal what the server returns after sync, including when the partner has private lines

### Implementation for User Story 1

- [X] T019 [US1] In `packages/shared/src/contracts/dashboard.ts`, define `DashboardResponse` (`no_plan` and `ready`), household and member headline fields, `privates`, `PlanInvite` and `transfer` exactly as in contracts/rest-api.md. `transfer.doneMinor` and `doneAt` stay null until US4
- [X] T020 [US1] Implement `backend/src/dashboard/application/services/dashboard-tag.ts`: tag from month revision, previous month revision, count and latest change of recurring rules, budget local date and caller membership id (R4), with one light query in `backend/src/dashboard/infrastructure/persistence/dashboard-tag.repository.ts`
- [X] T021 [US1] Implement `backend/src/dashboard/application/use-cases/get-dashboard.ts` and `services/dashboard-view.ts`: load the month through planning and tracking ports, compute on complete data, then redact other members' private lines into `privates`; return `no_plan` when the month is missing and set `planInvite` when it has no line, with `copyFrom` = most recent earlier month that has lines, or null
- [X] T022 [US1] Add `GET months/:monthStart/dashboard` with permission `transactions.read` in `backend/src/dashboard/presentation/http/dashboard.controller.ts`, moving `withEtag` from the transactions controller to `backend/src/shared-kernel/presentation/with-etag.ts` for both (T015 and T016 pass; depends on T020, T021)
- [X] T023 [P] [US1] Create `mobile/src/features/dashboard/query-keys.ts` (`['budgets', id, 'dashboard', 1, …]`, R6) and `api.ts`
- [X] T024 [US1] Create `mobile/src/features/dashboard/local-dashboard.ts` and `use-dashboard.ts`: 2 s poll with `If-None-Match` while focused and active; recompute with `computeFigures` only while transactions wait to sync (T018 passes; depends on T023)
- [X] T025 [P] [US1] Create `mobile/src/features/dashboard/month-header.tsx`: month name, status as text, days left after today computed on the device from the budget's time zone ("last day", "ended, not closed", start date for a future month), and the "Us"/member switch
- [X] T026 [P] [US1] Create `mobile/src/features/dashboard/headline.tsx`: household and member numbers with the shared amount component, number of lines not tracked beside "spent so far", non-counted income apart
- [X] T027 [P] [US1] Create `mobile/src/features/dashboard/header-menu.tsx`: members, this month's plan, tracking, all months, recurring payments, settings, account, change budget (R14)
- [X] T028 [US1] Rewrite `[budgetId]/index.tsx` as the dashboard: header, headline, menu, missing-income reminder, last-update notice, waiting-to-sync notice; keep the `budgetsApi.open` call; remove the old hero, member list, links and `HomeBalance` use. Add i18n keys (T017 passes; depends on T024–T027)

**Checkpoint**: MVP. The household has a home screen that answers the main question

---

## Phase 4: User Story 2 - Create the month when there is no plan (Priority: P1)

**Goal**: A missing plan becomes a one-tap invitation.

**Independent Test**: With Novembre and no Décembre, open on 1 December and tap "Create from Novembre": Décembre exists in Draft and its dashboard shows.

### Tests for User Story 2

- [X] T029 [P] [US2] Write `backend/test/dashboard/us2-no-plan.e2e-spec.ts`: `no_plan` with `copyFrom` = the latest earlier month even when a month was skipped; no earlier month → null; Viewer → `canCreate: false`; a month made only by an income → `ready` with `planInvite`, and creating fills it and keeps the income; two simultaneous creations → one month
- [X] T030 [P] [US2] Write `mobile/src/features/dashboard/no-plan.test.tsx`: the button names the source month; one tap creates it and shows the dashboard; `MONTH_EXISTS` reloads without an error; offline disables creation with an explanation; Viewer sees no button; no earlier month offers scratch and import

### Implementation for User Story 2

- [X] T031 [US2] Create `mobile/src/features/dashboard/no-plan-card.tsx`, posting `{ periodStart, source: { kind: 'month', monthStart: copyFrom, includeOneOff: false } }` through `planningApi`; links to `[budgetId]/months/new.tsx` and `[budgetId]/months/import/index.tsx` when there is no source
- [X] T032 [US2] Show the card in `[budgetId]/index.tsx` alone for `no_plan`, and above the figures when `planInvite` is set; fix any gap found by T029 in `backend/src/dashboard/application/use-cases/get-dashboard.ts` (T029 and T030 pass)
- [X] T033 [US2] Create `mobile/src/features/dashboard/empty-section.tsx` (why it is empty, what to do next) and use it for a month with a plan but no transactions

**Checkpoint**: The home screen is useful every day of the year

---

## Phase 5: User Story 3 - Know what needs attention (Priority: P2)

**Goal**: Up to three ordered alerts and one bar per envelope.

**Independent Test**: Negative plan, envelopes at 105% and 85%, open balance: three alerts in order, "1 more", each opening its subject.

### Tests for User Story 3

- [X] T034 [P] [US3] Write `packages/shared/test/dashboard/alerts.spec.ts`: FR-014 order, then amount descending, then id; unplanned at exactly 10% of counted income raises nothing, above raises, no income raises nothing; envelopes at 800‰, 801‰, 1000‰ and above; Closed keeps only balances; others' private lines raise nothing for the viewer
- [X] T035 [P] [US3] Write `packages/shared/test/dashboard/expected.spec.ts`: active rule day first, otherwise first transaction day last month matched by `seriesId`; clamped to the period's last day; non-1 month start day; "Loyer" on 5 October → alert on 9 November, not on the 8th; paused rule ignored; envelope without a rule excluded
- [X] T036 [P] [US3] Write `mobile/src/features/dashboard/alerts-envelopes.test.tsx`: at most 3 alerts and "N more"; no section when empty; each opens its target; bars expose their values to screen readers; over budget shows icon and "over budget by 20,00 €"

### Implementation for User Story 3

- [X] T037 [US3] Implement `packages/shared/src/domain/dashboard/alerts.ts` (`computeAlerts`) and `expected.ts` (`expectedPayments`) (T034 and T035 pass)
- [X] T038 [US3] Add `alerts`, `envelopes`, `envelopesWithinBudget` and `expected` to `packages/shared/src/contracts/dashboard.ts` and to `backend/src/dashboard/application/services/dashboard-view.ts` and `get-dashboard.ts` (rules, last month's lines and transactions); add private envelope and private payment cases to `backend/test/dashboard/privacy.e2e-spec.ts` and `backend/test/dashboard/us3-alerts.e2e-spec.ts` (date change alone raises the alert)
- [X] T039 [P] [US3] Create `mobile/src/components/charts/progress-bar.tsx`: tokens only, one accessible element stating its values
- [X] T040 [US3] Create `mobile/src/features/dashboard/alerts-section.tsx` and `envelopes-section.tsx`; open `months/[monthStart]/envelope/[lineId]`, `tracking` or the plan; add both to `[budgetId]/index.tsx` and to `local-dashboard.ts` (T036 passes; depends on T038, T039)

**Checkpoint**: The dashboard says what to act on

---

## Phase 6: User Story 4 - Mark the transfer to the joint account as done (Priority: P2)

**Goal**: Each member ticks their transfer and the partner sees it.

**Independent Test**: Maëlle ticks 1 862,52 €; Fabien sees it. Her share rises by 10 €: "10,00 € more to transfer".

### Tests for User Story 4

- [X] T041 [P] [US4] Write `backend/test/dashboard/us4-transfer.e2e-spec.ts`: tick, repeat with a new amount, untick, untick when not ticked → 204 without history; only one's own; Viewer → 403; former or non-contributing member → `NOT_CONTRIBUTING`; changed planned amount → `STALE_STATE` and nothing stored; Closed → `MONTH_CLOSED`; history uses entity `month`, action `updated`, field `transferDone`; no transaction created. Add both routes to `backend/test/authz/budget-route-cases.ts`
- [X] T042 [P] [US4] Write `mobile/src/features/dashboard/transfer-row.test.tsx`: four states of data-model.md; the partner's row is read-only; offline disables with an explanation; `STALE_STATE` shows the new amount and leaves it unticked

### Implementation for User Story 4

- [X] T043 [US4] Add `NOT_CONTRIBUTING` to `packages/shared/src/contracts/errors.ts` and `backend/src/shared-kernel/presentation/http-status.ts` (403), and `TransferMark` request and response to `packages/shared/src/contracts/dashboard.ts`
- [X] T044 [US4] Implement `backend/src/dashboard/infrastructure/persistence/member-transfer.repository.ts`, `application/use-cases/transfers.ts` (through `MonthWriter.run`, permission `entries.write`) and the `PUT`/`DELETE months/:monthStart/transfers/me` routes; fill `transfer.doneMinor` and `doneAt` in `dashboard-view.ts` (T041 passes)
- [X] T045 [US4] Create `mobile/src/features/dashboard/transfer-row.tsx` with checkbox role and haptic, and use it in `headline.tsx` (T042 passes)
- [X] T046 [US4] Add the sentence for `transferDone` to `mobile/src/features/planning/history-sentence.ts` and its test `history-sentence.test.ts`

**Checkpoint**: The monthly transfer no longer needs a message to check

---

## Phase 7: User Story 5 - Drill down from any number (Priority: P2)

**Goal**: Every amount opens what it is made of.

**Independent Test**: Tap every amount on a populated dashboard: each list's total equals the figure, and back returns to the same place.

### Tests for User Story 5

- [X] T047 [P] [US5] Write `packages/shared/test/dashboard/breakdown.spec.ts` including a fast-check property: for every figure kind and viewer, total = figure; projected rows say whether planned or actual was used; others' private lines form one "Private" row
- [X] T048 [P] [US5] Write `mobile/src/features/dashboard/breakdown.test.tsx`: the sheet total equals the tapped figure; the button label says what it opens; back keeps the scroll position

### Implementation for User Story 5

- [X] T049 [US5] Implement `packages/shared/src/domain/dashboard/breakdown.ts`: `figureBreakdown` for income, planned, spent, projected or final left over, what's left, transfer and personal spending (T047 passes)
- [X] T050 [US5] Create `[budgetId]/breakdown.tsx` as a form sheet (registered in `[budgetId]/_layout.tsx`) and `mobile/src/features/dashboard/figure.tsx`, a tappable amount with a 44 pt target; use it in `headline.tsx` (T048 passes)

**Checkpoint**: Every headline number can be checked

---

## Phase 8: User Story 6 - Understand where the money went (Priority: P2)

**Goal**: Groups, categories, unplanned share, savings and recent transactions.

**Independent Test**: On a month with known transactions, every figure matches the 003 and 004 screens.

### Tests for User Story 6

- [X] T051 [P] [US6] Write `packages/shared/test/dashboard/analysis.spec.ts` with properties: category rows (incl. uncategorized, unassigned, private) add up to month planned and actual; 150 € of 1 000 € → 150‰; total ≤ 0 → null; saved so far split by planned shares with the remainder rule, sign kept, equal when all shares are 0; untracked savings lines counted, not shown as 0; top 3 unplanned and last 5 recent exclude others' private ones; a member's recent = paid by them or on their personal lines
- [X] T052 [P] [US6] Write `mobile/src/features/dashboard/analysis-sections.test.tsx`: text alternatives equal the displayed values; empty states; member view shows that member's savings and recent transactions and labels household-only sections; no savings goal text (FR-022)

### Implementation for User Story 6

- [X] T053 [US6] Implement `packages/shared/src/domain/dashboard/analysis.ts` (`categoryTotals`, `unplannedShare`, `savedByMember`, `recentFor`) and extend `figures.ts` with savings fields (T051 passes)
- [X] T054 [US6] Add `groups`, `categories`, `unplanned`, `recent` and savings fields to `packages/shared/src/contracts/dashboard.ts` and `backend/src/dashboard/application/services/dashboard-view.ts`; extend `backend/test/dashboard/privacy.e2e-spec.ts` and add `backend/test/dashboard/us6-analysis.e2e-spec.ts` comparing with `GET …/tracking`
- [X] T055 [P] [US6] Create `mobile/src/components/charts/paired-bars.tsx` (planned and actual told apart by label and pattern, not color alone)
- [X] T056 [US6] Create `groups-section.tsx`, `unplanned-section.tsx`, `savings-section.tsx` and `recent-section.tsx` in `mobile/src/features/dashboard/`; "See all" opens `months/[monthStart]/transactions`; add them to `[budgetId]/index.tsx` and `local-dashboard.ts` (T052 passes; depends on T054, T055)
- [X] T057 [US6] Extend `figureBreakdown` in `packages/shared/src/domain/dashboard/breakdown.ts` and its property test to group, category, unplanned and savings figures, and make them tappable (depends on US5)

**Checkpoint**: The dashboard supports the monthly discussion

---

## Phase 9: User Story 7 - Look back at past months and trends (Priority: P3)

**Goal**: Past months with final figures, and six months of trends.

**Independent Test**: With 7 closed months, open the third: figures equal those frozen at closing, trends end at that month, and the three changes match a manual calculation.

### Tests for User Story 7

- [X] T058 [P] [US7] Write `packages/shared/test/dashboard/trends.spec.ts`: 200 € → 280 € = +400‰; ranking by absolute amount; `new` when the previous amount is 0; month in progress compares equal elapsed days, including when last month is shorter; full months give `comparedDays: null`; 1 month gives no change; others' private lines excluded from changes
- [X] T059 [P] [US7] Write `backend/test/dashboard/us7-trends.e2e-spec.ts`: at most 6 months ending with the one asked; `ETag` changes when any of them changes; closed dashboard equals the frozen summary; no private label or category in the other member's response. Add the route to `backend/test/authz/budget-route-cases.ts`
- [X] T060 [P] [US7] Write `mobile/src/features/dashboard/past-months.test.tsx`: Closed shows "final", "left over" and no days left; one tap returns to the current month; one month of data shows "trends start next month"

### Implementation for User Story 7

- [X] T061 [US7] Implement `packages/shared/src/domain/dashboard/trends.ts` (`computeTrends`) and the `Trends` contract (T058 passes)
- [X] T062 [US7] Implement `backend/src/dashboard/application/use-cases/get-trends.ts` and `GET months/:monthStart/dashboard/trends`, loading the months in one query per table (T059 passes)
- [X] T063 [US7] Support `?month=` in `[budgetId]/index.tsx`, previous/next month and "current month" in `month-header.tsx`, final wording for Closed, and make `[budgetId]/months/index.tsx` offer the dashboard of a month
- [X] T064 [US7] Create `mobile/src/components/charts/month-bars.tsx` and `mobile/src/features/dashboard/trends-section.tsx`, fetched on focus and when the dashboard tag changes, not polled; state the compared days (T060 passes)

**Checkpoint**: History is readable from the home screen

---

## Phase 10: User Story 8 - Share a monthly summary (Priority: P3)

**Goal**: The month as an image or PDF.

**Independent Test**: Share a closed month both ways: figures match the dashboard, and no private label appears.

### Tests for User Story 8

- [X] T065 [P] [US8] Write `packages/shared/test/dashboard/sharing.spec.ts`: `forSharing` sums the sharer's own private lines into "Private", removes their envelopes, and leaves every total unchanged; a scan of the result finds no private label or id
- [X] T066 [P] [US8] Write `mobile/src/features/dashboard/share.test.tsx`: preview before sharing; "provisional" with date unless Closed; files deleted after sharing and after a cancel; error message when sharing is unavailable

### Implementation for User Story 8

- [X] T067 [US8] In `mobile/`, run `npx expo install react-native-view-shot expo-print` after reading their SDK 58 docs, and make a new development build
- [X] T068 [US8] Implement `packages/shared/src/domain/dashboard/sharing.ts` (T065 passes)
- [X] T069 [US8] Create `mobile/src/features/dashboard/summary-card.tsx` (month, status, household and member headlines, envelopes, groups, savings) taking only the output of `forSharing`, and `share-files.ts` (PNG capture; PDF from the PNG inlined as base64; delete afterwards)
- [X] T070 [US8] Create `[budgetId]/share.tsx` with preview, full text alternative, and image and PDF buttons; open it from `header-menu.tsx` (T066 passes)

**Checkpoint**: A month can be kept or sent

---

## Phase 11: User Story 9 - Receive a recap when a month is closed (Priority: P3)

**Goal**: One opt-in notification per closed month, with no amounts.

**Independent Test**: Recap on for Maëlle only; close, reopen, close: one push, to Maëlle, opening Novembre.

### Tests for User Story 9

- [X] T071 [P] [US9] Write `backend/test/dashboard/us9-recap.e2e-spec.ts`: off by default; only members who turned it on; once across reopen and close; none for imported or previously closed months; none for a former member; payload and push text contain no amount, count or line label; a failed close queues nothing. Add the preference routes to `backend/test/authz/budget-route-cases.ts` (a Viewer may write their own)
- [X] T072 [P] [US9] Write `mobile/src/features/dashboard/recap.test.tsx`: turning it on asks for permission; a refusal leaves it off and explains; a Closed month shows the amount saved and envelopes within budget

### Implementation for User Story 9

- [X] T073 [US9] Add `month.closed` `{ budgetId, monthStart, recipientUserIds }` to `packages/shared/src/contracts/outbox.ts` and `RecapPreference` to `packages/shared/src/contracts/dashboard.ts`
- [X] T074 [US9] Implement `backend/src/dashboard/infrastructure/persistence/recap-preference.repository.ts`, `application/use-cases/recap-preference.ts` and `GET`/`PUT recap-preference` (permission `budget.read`, caller's own only)
- [X] T075 [US9] Add a `monthClosed` hook to `backend/src/planning/application/services/planning-hooks.ts`, called by `ChangeMonthStatus` inside its transaction when `recap_queued_at` is null, then set it; map the column in `budget-month.ts` and `drizzle-month.repository.ts`; set it in `import-months.ts` for months created Closed. Register the hook in `backend/src/dashboard/` to publish the outbox message
- [X] T076 [US9] Handle `month.closed` in `backend/src/budgets/infrastructure/notifications/budget-notifications.handler.ts` with text in `budget-mail-content.ts`: "Novembre 2026 est clôturé" / "Voir le récap", opening `/budgets/:id?month=…` (T071 passes; depends on T074, T075)
- [X] T077 [US9] Add the recap switch to `[budgetId]/settings/index.tsx` and a recap line (amount saved, or planned savings when none is tracked, and `envelopesWithinBudget`) to the Closed dashboard in `mobile/src/features/dashboard/recap-line.tsx` (T072 passes; depends on US3, US6, US7)

**Checkpoint**: All stories work

---

## Phase 12: Polish & Cross-Cutting Concerns

- [X] T078 [P] Add transfer marks and recap preferences to the GDPR export in `backend/src/dashboard/infrastructure/export/dashboard-export.contributor.ts`, with `backend/test/dashboard/export.e2e-spec.ts`
- [X] T079 [P] Write `backend/test/dashboard/performance.e2e-spec.ts`: 80 lines, 300 transactions, 6 members: dashboard p95 < 300 ms, `304` < 50 ms
- [X] T080 [P] Write `backend/test/dashboard/logging.e2e-spec.ts`: no amount or label in logs for any dashboard route or the recap
- [X] T081 [P] Remove what the old home left unused: `mobile/src/features/tracking/home-balance.tsx` and `budgets.home.*` keys no longer referenced in `mobile/src/i18n/fr.json` and `en.json`
- [ ] T082 Accessibility pass on `mobile/src/features/dashboard/` and `mobile/src/components/charts/`: screen reader, largest text, dark mode, grayscale, 6 members and many envelopes (SC-008)
- [X] T083 Run lint, typecheck and every test suite in `packages/shared`, `backend` and `mobile`, and fix failures
- [ ] T084 Run the 20 manual scenarios of `specs/005-monthly-dashboard/quickstart.md` on two devices, including scenario 5 (offline transaction kept across a version change) and a real push
- [ ] T085 Measure SC-001, SC-002 and SC-007 as described in `specs/005-monthly-dashboard/quickstart.md` on a release build, and record the results in that file

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup** → **Foundational** → all stories. T006 names `dashboardKeys`; use the key prefix from R6 until T023 creates the file
- **Polish** follows the stories being shipped

### User Story Dependencies

| Story | Needs | Why |
|---|---|---|
| US1 | Foundational | |
| US2, US3, US4, US5 | US1 | They extend its screen and response |
| US6 | US1; T057 also needs US5 | Breakdowns of the new figures |
| US7 | US1, US6 | Trends use category and savings functions |
| US8 | US3, US6 | The summary shows envelopes, groups and savings |
| US9 | US1, US3, US6, US7 | The push opens `?month=`, which shows saved amount and envelopes |

### Within Each Story

Tests first and failing, then shared code, then backend, then mobile.

### Parallel Opportunities

- Setup: T002 and T003. Foundational: startup (T004–T009), schema (T010–T011) and figures (T012–T014) are three independent tracks
- After US1: US2, US3, US4 and US5 can be built side by side, but all edit `contracts/dashboard.ts`, `dashboard-view.ts`, `headline.tsx` or `[budgetId]/index.tsx`; merge those edits one story at a time
- All [P] test tasks of a story can be written together

## Parallel Example: User Story 1

```bash
# Tests first, together:
Task: "T015 backend/test/dashboard/us1-dashboard.e2e-spec.ts"
Task: "T016 backend/test/dashboard/privacy.e2e-spec.ts"
Task: "T017 mobile/src/features/dashboard/dashboard-screen.test.tsx"
Task: "T018 mobile/src/features/dashboard/local-dashboard.test.ts"

# Then the separate components:
Task: "T025 month-header.tsx"
Task: "T026 headline.tsx"
Task: "T027 header-menu.tsx"
```

---

## Implementation Strategy

### Ship the startup fix first

T004–T009 fix problems that already affect feature 004. They can be merged and released on their own. **Do not change the app version before T006 is in that release.**

### MVP

Setup + Foundational + **US1 + US2**. US1 alone works mid-month, but the home screen would be empty on the first of each month without US2. Stop and run quickstart scenarios 1–7.

### Incremental delivery

1. MVP → 2. US3 and US4 (act) → 3. US5 and US6 (understand) → 4. US7, US8, US9 (look back, share, recap)

Deploy the backend before the app at each step: new response fields are additive.

## Notes

- Commit after each task or logical group, e.g. `feat(shared): add dashboard figures [#n]`
- Stop at any checkpoint to validate the story on its own
