---

description: "Task list for 006-cooperative-gamification"
---

# Tasks: Cooperative Gamification

**Input**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/rest-api.md](./contracts/rest-api.md), [quickstart.md](./quickstart.md)

**Tests**: Included; domain functions are written test-first (Principle II) and every budget route has a refusal test (Principle III).

**Format**: `[ID] [P?] [Story]`. **[P]**: can run in parallel. R1–R10 refer to research.md. `[budgetId]/` means `mobile/src/app/(app)/budgets/[budgetId]/`.

---

# Release 1 — Both habits (US1, US2, US4)

## Phase 1: Setup and foundations

- [X] T001 Create the git branch `006-cooperative-gamification`
- [X] T002 Write `packages/shared/src/contracts/habits.ts`; add `REVIEW_NOT_AVAILABLE` to `errors.ts` and optional `timeZone` to `push.ts`
- [X] T003 Add `schema/habits.ts`, `push_device.time_zone` and `budget.habits_since`; generate `backend/drizzle/0009_habits.sql` with its data step; test it in `backend/test/habits/migration.e2e-spec.ts`
- [X] T004 Create `backend/src/habits/habits.module.ts` with its ports and repositories; register it in `app.module.ts`

## Phase 2: US1 — Shared logging streak (P1) 🎯

- [X] T005 [P] [US1] Write `packages/shared/test/habits/streak.spec.ts` and `streak.property.spec.ts` (≥ 1 000 runs, independent oracle, create/delete sequences)
- [X] T006 [US1] Implement `packages/shared/src/domain/habits/check-in.ts` and `streak.ts` (T005 passes)
- [X] T007 [P] [US1] Write `backend/test/habits/us1-streak.e2e-spec.ts`; add the routes to `backend/test/authz/budget-route-cases.ts`
- [X] T008 [US1] Implement `GET habits` and `PUT check-ins/:day` (T007 passes)
- [X] T009 [P] [US1] Write `mobile/src/features/habits/streak-card.test.tsx`
- [X] T010 [US1] Implement the habits queries, the queued "nothing spent" write and the streak card on the dashboard (T009 passes)

**Checkpoint**: The household sees one shared streak

## Phase 3: US2 — Close the month together (P1)

- [X] T011 [P] [US2] Write `packages/shared/test/habits/review.spec.ts`: availability, summary without private lines, new amounts to the cent
- [X] T012 [US2] Implement `packages/shared/src/domain/habits/review.ts` (T011 passes)
- [X] T013 [P] [US2] Write `backend/test/habits/us2-review.e2e-spec.ts`: all-or-nothing, stale data, badge once, reopening, private and foreign lines, next month created or edited
- [X] T014 [US2] Implement `POST months/:monthStart/review` (T013 passes; 003 closing tests unchanged)
- [X] T015 [P] [US2] Write `mobile/src/features/habits/review-screen.test.tsx`
- [X] T016 [US2] Implement `[budgetId]/months/[monthStart]/review.tsx`, the invitation on the dashboard and the month badge (T015 passes)

**Checkpoint**: A month can be closed together

## Phase 4: US4 — My settings and nudges (P2)

- [X] T017 [P] [US4] Write `packages/shared/test/habits/nudge.spec.ts`: priority, quiet hours, one per day, slowing down
- [X] T018 [US4] Implement `packages/shared/src/domain/habits/nudge.ts` (T017 passes)
- [X] T019 [P] [US4] Write `backend/test/habits/us4-nudges.e2e-spec.ts`: preferences are personal, one push across budgets and runs, none at night, for Viewers, after a check-in or a recap; no private content
- [X] T020 [US4] Implement `PUT habit-preferences`, the push device time zone and the hourly job (T019 passes)
- [X] T021 [P] [US4] Write `mobile/src/features/habits/preferences.test.tsx`
- [X] T022 [US4] Implement the preferences in `[budgetId]/settings/index.tsx`; send the device's time zone (T021 passes)

**Checkpoint**: Each member decides what they see and hear

## Phase 5: Release 1 finish

- [X] T023 Add the new data to the GDPR export, with a test
- [X] T024 Performance test of `GET habits` with 3 years of transactions
- [X] T025 Run every suite, lint and typecheck
- [ ] T026 Manual scenarios of quickstart.md on devices: push, screen reader, largest text, dark mode, SC-003 and SC-004 timings

**Stop here and use it before starting release 2.**

---

# Release 2 — Warmth (US3, US5)

**Needs first**: final or placeholder artwork (R10); the app icon decision (R9)

- [X] T027 Decide the alternative app icon after checking Expo SDK 58 support (R9)
- [X] T028 Migration: `mascot`, `savings_goal`, `goal_change`, `celebration_seen`, `goal_line` (instead of `goal_milestone` and `budget_line.goal_id`, R12 and R13)
- [X] T029 [US3] Mood, fluff and celebrations in `domain/habits/mascot.ts`, test-first
- [X] T030 [US3] Mascot routes: name, collar, celebrations seen; mascot name in nudges
- [X] T031 [US3] Mascot component: 5 poses, 5 fluff levels, still version, text labels
- [X] T032 [US3] Mascot on the dashboard: tap actions, brushing with its button, empty states, its off switch
- [X] T033 [US5] Jar figures and milestones in `domain/habits/goals.ts`, test-first
- [X] T034 [US5] Goal routes and history; link lines; links follow the line's series; a line made private stops counting
- [X] T035 [US5] Goals screens and jars; dashboard savings section (005 FR-022)
- [X] T036 Release 2 finish: export, authz, privacy, performance, quick-add timing

---

# Release 3 — Rewards (US6–US9)

- [ ] T037 [US6] Bones and sweep limit in `domain/habits/bones.ts`, test-first
- [ ] T038 [US6] Sweeps in the review request; leftovers step in the review
- [ ] T039 [US7] Badges and unlocking in `domain/habits/badges.ts`, test-first; badges and wardrobe screens
- [ ] T040 [US8] Challenges: migration, `domain/habits/challenges.ts` test-first, routes, screen
- [ ] T041 [US9] Year in review: `domain/habits/year.ts` test-first, route, screen, sharing
- [ ] T042 Measure SC-001 and SC-002 with dates and yes/no facts only (FR-049)
- [ ] T043 Release 3 finish: export, authz, privacy, wording review (SC-009)

## Dependencies

- T002–T004 before everything else. US1, US2 and US4 are independent after them, except that nudges read the streak (T006) and review availability (T012)
- US6 needs US2 and US5; US7 needs US6
