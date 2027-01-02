---

description: "Task list for 008-edit-for-everyone"
---

# Tasks: Edit Incomes and Expenses for Everyone

**Input**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/rest-api.md](./contracts/rest-api.md), [quickstart.md](./quickstart.md)

**Tests**: Included, written first and seen failing: the constitution asks for it for shared rules (II) and refusals (III).

**Format**: `[ID] [P?] [Story]`. **[P]**: other files, no unfinished dependency. R1–R8 refer to research.md.

**Short paths**: `planning/` = `backend/src/planning/application/`, `tracking/` = `backend/src/tracking/application/`, `B/` = `web/src/routes/budgets/$budgetId/`, `M/` = `B/months/$monthStart/`.

**Always**: do not modify `mobile/`. New wording goes in both `web/src/i18n/fr.json` and `en.json`, edited by one task at a time. When an existing test expects the old refusal on a line that is not private, change it to expect success and add the private-line refusal beside it.

---

## Phase 1: Setup

- [X] T001 Create branch `008-edit-for-everyone` from `007-web-app`, leaving the uncommitted `README.md`, `docker-compose.yml` and root `package.json` out of every commit

## Phase 2: Foundations (block every story)

- [X] T002 Write failing tests for `canEditItem` in `packages/shared/test/permissions.spec.ts`: every role × shared, mine, someone else's, someone else's private, former member's ("Who may change an item" in data-model.md)
- [X] T003 Implement `canEditItem(role, me, { ownerId, isPrivate }, activeMemberIds)` in `packages/shared/src/domain/permissions.ts` (R1); correct the comment of `income.write.own`; export it and rebuild the package
- [X] T004 [P] Add to `packages/shared/src/contracts/income.ts` an optional `membershipId` (uuid) on `CreateIncomeRequest` and a new `ConfirmIncomesRequest` (`membershipId` uuid, optional; an absent body is valid), and to `packages/shared/src/contracts/months.ts` `ChangeView.owner` (`PersonRef`, nullable, default null)

### Existing leak (R5)

- [X] T005 Write failing tests in `backend/test/tracking/recurring-privacy.e2e-spec.ts`: a rule on Maëlle's private line is absent from Fabien's list and export, answers `NOT_FOUND` to Fabien's PATCH and DELETE, is "private" in Fabien's history, and stays fully usable by Maëlle
- [X] T006 Return `isPrivate` from `seriesInfo` in `backend/src/tracking/domain/ports/repositories.ts` and `backend/src/tracking/infrastructure/persistence/drizzle-other.repositories.ts`; in `tracking/use-cases/recurring.ts`, filter `list`, refuse `patch` and `remove` with `NOT_FOUND` before the version check, and record `isPrivate` and `ownerMembershipId`; leave these rules out in `backend/src/tracking/infrastructure/export/tracking-export.contributor.ts`
- [X] T007 Write `backend/drizzle/0012_private_rule_history.sql` (data only, with its entry in `backend/drizzle/meta/_journal.json`) as in "Data correction" of data-model.md; test kept, deleted and shared-line rules, and a second run, in `backend/test/tracking/private-rule-history-migration.e2e-spec.ts`

### History names the person concerned (R7)

- [X] T008 Write failing tests in `backend/test/planning/history-owner.e2e-spec.ts`: `owner` is set for incomes and personal lines, null for shared items and for entries hidden from the reader
- [X] T009 Return `owner` from `toView` in `planning/use-cases/status-and-history.ts`
- [X] T010 In `web/src/features/planning/history-sentence.ts`, name the person concerned when they are not the author, for incomes, lines, transactions and recurring expenses ("Fabien a modifié le revenu de Maëlle de … à …"), and keep today's sentences otherwise; cases first in `web/src/features/planning/history-sentence.test.ts`

**Checkpoint**: the leak is closed and can ship on its own.

---

## Phase 3: User Story 1 - Set everyone's incomes (P1) 🎯 MVP

**Goal**: An editor adds, changes, deletes and confirms anyone's incomes.

**Independent test**: As an editor, enter all incomes of a new month for two people, then sign in as the other person and see the same incomes and totals.

### Tests first

- [X] T011 [US1] Write failing tests in `backend/test/planning/everyone-incomes.e2e-spec.ts`: Member changes Owner's income and the reverse; add, change, delete, confirm for someone else; proportional lines divided again; `is_primary` on that person's first income; `membership_id` never changes; `STALE_STATE` on an old version; Viewer, outsider, former member, person of another budget and closed month refused with nothing changed; requests without `membershipId` still mean the caller. Update the income part of `backend/test/planning/us1-plan-month.e2e-spec.ts`
- [X] T012 [P] [US1] Write failing component tests in `web/src/features/planning/planning.test.tsx`: a section per person, each with add and confirm; name in each form's accessible name; deletion asks first with the name; no control for a Viewer or offline

### Server

- [X] T013 [US1] In `planning/use-cases/income-lines.ts`, let `add` and `confirm` take a target person, default the caller, check that they contribute to the month and are current members (R3), and replace `ownIncome` with `canEditItem`; leave `UpsertPrimaryIncome` unchanged
- [X] T014 [US1] Read `membershipId` for adding and confirming in `backend/src/planning/presentation/http/months.controller.ts`, accepting a confirm request without body
- [X] T015 [US1] Set incomes' `editable` with `canEditItem` in `planning/services/month-detail-view.ts`

### Web

- [X] T016 [US1] Pass `membershipId` from `createIncome` and `confirmIncomes` in `web/src/features/planning/api.ts`
- [X] T017 [US1] In `web/src/features/planning/income-editor.tsx`, take the person concerned: send it when adding, show their name when it is not me, and ask before deleting someone else's income with their name
- [X] T018 [US1] In `web/src/features/planning/confirm-incomes.tsx`, confirm one given person's incomes, with their name when it is not me
- [X] T019 [US1] In `M/income.tsx`, show one section per contributing person, mine first, each with its editors, add form and confirm button; readable rows when nothing may be changed
- [X] T020 [US1] Show the confirm action of the plan page for each person waiting in `M/index.tsx`, using `flags.incomesToConfirm`
- [X] T021 [US1] Update the wording in `web/src/i18n/fr.json` and `en.json`: income screen texts that say only the person can edit, and `NOT_INCOME_OWNER` ("Cette personne ne fait plus partie du budget.")
- [X] T022 [US1] Browser test of quickstart scenarios 1 to 4 and 15 in `web/e2e/us8-everyone.spec.ts`, including the change reaching the other person's open page within 5 s

**Checkpoint**: incomes work alone and can be released.

---

## Phase 4: User Story 2 - Plan everyone's personal expenses (P2)

**Goal**: An editor adds, changes, reorders and deletes anyone's personal lines that are not private.

**Independent test**: As an editor, add, change and delete a personal line of another person, and check that person's totals.

### Tests first

- [X] T023 [US2] Write failing tests in `backend/test/planning/everyone-lines.e2e-spec.ts`: add, change, delete in both directions; only that person's figures change; both scopes; `isPrivate: true` for someone else refused; private line `NOT_FOUND` for every write; personal line never moves between people; reordering with hidden lines keeps their positions and its `STALE_STATE` names visible ids only; "from this month on" skips a later month where the line is private; Viewer, outsider, former member and closed month refused. Update the line part of `backend/test/planning/us1-plan-month.e2e-spec.ts` and check `us4-privacy.e2e-spec.ts` beside it
- [X] T024 [P] [US2] Write failing component tests in `web/src/features/planning/planning.test.tsx`: "add" in each section opens the form for that person; name visible; private switch only on my lines; a line that became private closes the form with a reason and reloads the month

### Server

- [X] T025 [US2] In `planning/use-cases/lines.ts`, replace the checks of `create`, `update`, `remove` with `canEditItem` and the rules "Updating" and "Private" of data-model.md
- [X] T026 [US2] In `reorder` of the same `planning/use-cases/lines.ts`, compare and place visible lines only (R4)
- [X] T027 [P] [US2] Skip later lines that are private to someone else in `planning/services/propagate-recurring.ts`
- [X] T028 [US2] Set lines' `editable` with `canEditItem` in `planning/services/month-detail-view.ts`
- [X] T029 [P] [US2] Apply the rule to month review adjustments in `backend/src/habits/application/use-cases/complete-review.ts`, private lines still `NOT_FOUND`; cover it in the review suite of `backend/test/habits/`

### Web

- [X] T030 [US2] Set `canAdd` for every current member's section in `web/src/features/planning/plan-sections.ts`, and add the owner to the line address (`owner=<membership id>`, no name) in `plan-list.tsx`, `plan-table.tsx` of `web/src/features/planning/` and `M/line.tsx`
- [X] T031 [US2] In `web/src/features/planning/line-panel.tsx`, work for the line's owner instead of me: request, live summary, name shown; choice of person when adding or when a shared line becomes personal; private switch only for my lines; `NOT_FOUND` on save closes the form with a reason and reloads the month
- [X] T032 [US2] Name the person when deleting someone else's line, in `web/src/features/planning/line-panel.tsx`
- [X] T033 [US2] Show the owner's name beside other people's lines in the month review, in `web/src/features/habits/use-review.ts` and `web/src/features/habits/review-parts.tsx`; cases in `review-page.test.tsx`
- [X] T034 [US2] Update the wording in `web/src/i18n/fr.json` and `en.json`, including `NOT_LINE_OWNER` ("Seule la personne concernée peut faire cela sur cette ligne."), which also serves goals
- [X] T035 [US2] Browser test of quickstart scenarios 5 to 8 in `web/e2e/us8-everyone.spec.ts`

**Checkpoint**: one person can prepare a complete month for two.

---

## Phase 5: User Story 3 - Record everyone's spending (P3)

**Goal**: An editor records, changes and deletes expenses on anyone's lines that are not private.

**Independent test**: As an editor, record, change and delete a transaction on another person's personal line, and check the line's actual amount.

### Tests first

- [X] T036 [US3] Write failing tests in `backend/test/tracking/everyone-transactions.e2e-spec.ts`: record, change, delete, "paid as planned", recurring expense and CSV import on someone else's line; actual amount follows; history names author and owner; a split using one private line of someone else stays hidden and refused; Viewer, outsider, former member and closed month refused. Update the old refusals in `us1-record`, `us2-tracking`, `us5-edit` and `us8-9.e2e-spec.ts` of `backend/test/tracking/`
- [X] T037 [P] [US3] Write failing component tests in `web/src/features/tracking/quick-add.test.tsx`: first chips and suggestion never contain someone else's line, even when its label is the most used; "all lines" lists them last with the name; payer proposed, kept once chosen by hand, back to me with my line; own expense needs the same presses as before

### Server

- [X] T038 [US3] Replace the three owner checks (`resolveParts`, `assertCanEdit`, `paidAsPlanned`) with `canEditItem` in `tracking/use-cases/transactions.ts`, checking every part's line, and the callers of `resolveParts` such as `tracking/use-cases/import-transactions.ts`
- [X] T039 [US3] Set `can.edit` and `can.delete` with the same rule in `tracking/services/tracking-views.ts`
- [X] T040 [US3] Store the owner of the personal line in `record` of `tracking/services/txn-writer.ts` ("Change record" in data-model.md)
- [X] T041 [US3] Apply `canEditItem` in `assertSeries` of `tracking/use-cases/recurring.ts`, and when changing or deleting a rule

### Web

- [X] T042 [US3] Make `isUsable` in `web/src/features/planning/plan-sections.ts` accept every visible line of a current member, also offline, and add a label helper giving "Sport · Maëlle" for someone else's line
- [X] T043 [US3] In `web/src/features/tracking/quick-add-form.tsx`, keep first chips and suggestion to shared lines and mine; list other people's lines last under "all lines"; propose the payer (R6). Limit the automatic line suggestions of `web/src/features/tracking/csv/import-model.ts` the same way, with a case in its tests
- [X] T044 [US3] Use the names, mine first, in `web/src/features/tracking/transaction-panel.tsx`, and ask before deleting with the person's name
- [X] T045 [P] [US3] Use the names and propose the payer in `B/recurring/edit.tsx`
- [X] T046 [P] [US3] Show the person's name in "paid as planned" on someone else's line in `M/tracking.tsx`
- [X] T047 [US3] Check that a refused offline expense keeps its details and gives the reason in "À résoudre", in `web/src/features/tracking/sync.test.tsx`
- [X] T048 [US3] Browser test of quickstart scenarios 9 to 12 in `web/e2e/us8-everyone.spec.ts`

**Checkpoint**: every story works.

---

## Phase 6: Polish

- [X] T049 [P] Test that no label or amount of a private line reaches another editor in month, tracking, dashboard, history, recurring, hints, `STALE_STATE` answers, export and server log, in `backend/test/privacy.e2e-spec.ts` (SC-003)
- [X] T050 [P] Add the changed screens to `web/e2e/accessibility.spec.ts` and `accessibility-large-text.spec.ts`: light, dark, 200% text, 375 and 1280 px, keyboard alone
- [X] T051 Search for remaining "only mine" checks (`NOT_LINE_OWNER`, `NOT_INCOME_OWNER`, `ownerMembershipId !==`) in `backend/src` and `web/src`; only goals may keep theirs
- [X] T052 Run the phone app's tests unchanged and read its plan, income, quick-add and recurring screens against the new flags; record the effects in `specs/008-edit-for-everyone/quickstart.md`
- [X] T053 [P] Note in `specs/003-monthly-budget-planning/spec.md` (FR-010, FR-018) and `specs/004-transaction-tracking/spec.md` (FR-009, FR-018) that spec 008 replaces them; update `README.md` only if it describes these rules
- [X] T054 Run every check of quickstart.md, independent suites at the same time, and record the results there
- [ ] T055 With real people: SC-001, SC-005, SC-006 and a screen reader pass; needs the owner

---

## Dependencies

- Phase 1 → Phase 2 → stories → Phase 6.
- In Phase 2: T002 → T003; T005 → T006 → T007; T004 → T008 → T009 → T010. These three chains touch different files.
- **US1**: needs Phase 2 only.
- **US2**: needs Phase 2 only. Shares `month-detail-view.ts`, `M/index.tsx` and the translation files with US1, so do it after US1 if one person works.
- **US3**: its server part needs Phase 2 only. T042 follows T030, same file.
- Within a story: failing tests, server, web, browser test.

## Parallel examples

- **Phase 2**: T002, T004 and T005.
- **US1**: T011 with T012.
- **US2**: T023 with T024; then T025 with T027 and T029.
- **US3**: T036 with T037; then T045 with T046 after T042.
- **Polish**: T049, T050 and T053.

## Implementation strategy

1. **Leak first** (T001–T010): it is worth shipping whatever happens to the rest.
2. **MVP**: US1. Incomes drive every other figure.
3. **US2**, then **US3**, each tested and committed on its own.
4. Polish, then the trials with people.
