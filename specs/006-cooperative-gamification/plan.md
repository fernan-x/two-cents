# Implementation Plan: Cooperative Gamification

**Branch**: `006-cooperative-gamification` | **Date**: 2026-12-31 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/006-cooperative-gamification/spec.md`

## Summary

Every reward is worked out from existing records by pure shared functions; only people's choices are stored. Nothing can then be inflated by creating and deleting transactions, and nothing needs repair. The feature ships in three releases: **both habits** (US1, US2, US4), **warmth** (US3, US5), **rewards** (US6–US9). The monthly review runs the existing create-month, edit-line and close use cases inside one database transaction.

## Technical Context

**Language/Version**: TypeScript 6 (strict), Node 24.9+, React Native 0.88 (Expo SDK 58)

**Primary Dependencies**: Existing only for release 1. The alternative app icon (FR-023, release 2) may need one native package, to be checked first (research R9)

**Storage**: PostgreSQL 18, migration `0009_habits.sql` (4 tables, 2 columns). On device: the existing persisted cache and offline queue

**Testing**: Jest and fast-check (shared, test-first), Supertest on Postgres (e2e), React Native Testing Library

**Target Platform**: iOS 17+, Android 10+; Linux container for the API

**Project Type**: Mobile app + API with a shared TypeScript package

**Performance Goals**: Habits response p95 < 200 ms with 3 years of transactions; quick add unchanged (SC-005)

**Constraints**: Integer money; no amounts, labels or names in push, logs or analytics; no per-member figure anywhere; older app versions keep working

**Scale/Scope**: 2–6 members, 300 transactions a month; release 1: 4 routes, 1 job, 1 card, 1 screen, 1 settings block

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-checked after Phase 1 design.*

| # | Principle | Status | How this plan complies |
|---|---|---|---|
| I | Money is exact | ✅ | `bigint`; new amounts are split with the existing remainder rule; plan changes recorded in history by the existing use cases |
| II | Tested first | ✅ | `domain/habits` test-first; property test against an independent oracle |
| III | Privacy | ✅ | Guard and authz cases on every route; private lines excluded; push without amounts; data in the GDPR export |
| IV | Mobile-first | ✅ | Quick add untouched; the streak card never blocks the dashboard |
| V | Design system | ✅ | Existing cards, buttons, tokens and amount component |
| VI | French first | ✅ | All app text through i18n |
| VII | Contract-first | ✅ | New `contracts/habits.ts`; additive; `timeZone` on push devices is optional |
| VIII | Accessible | ✅ | Text for every state; no gesture without a button |
| IX | AI optional | N/A | No AI |
| X | Simplicity | ✅ | No counter, no event store, no points currency |

**Gate result: PASS.**

## Project Structure

### Documentation (this feature)

```text
specs/006-cooperative-gamification/
├── plan.md
├── research.md          # R1–R10
├── data-model.md
├── quickstart.md
├── contracts/rest-api.md
└── tasks.md
```

### Source Code (repository root) — release 1

```text
packages/shared/
├── src/contracts/habits.ts                # NEW; push.ts + timeZone; errors.ts + REVIEW_NOT_AVAILABLE
├── src/domain/habits/                     # NEW: check-in, streak, review, nudge
└── test/habits/

backend/
├── drizzle/0009_habits.sql
├── src/habits/                            # NEW module: application, domain/ports, infrastructure, presentation
├── src/budgets/                           # push device time zone
├── src/dashboard/dashboard.module.ts      # exports GetDashboard
└── test/habits/*.e2e-spec.ts              # + authz route cases

mobile/src/
├── app/(app)/budgets/[budgetId]/months/[monthStart]/review.tsx
├── app/(app)/budgets/[budgetId]/index.tsx            # streak card, review invitation
├── app/(app)/budgets/[budgetId]/settings/index.tsx   # preferences
├── features/habits/
└── features/tracking/mutations.ts                    # "nothing spent" in the offline queue
```

**Structure Decision**: Same layout as 001–005. `habits` reads planning, tracking and dashboard; none of them depends on it.

## Post-Design Constitution Re-check

- II: streak, review and nudge rules have no copy outside `domain/habits` ✅
- III: `nothing_spent_day` and `month_review` hold no member id, so "who did it" cannot be shown ✅
- VII: 001–005 responses are unchanged ✅
- X: closing and line editing are reused as they are, without refactoring ✅

**Result: PASS.**

## Complexity Tracking

| Addition | Why needed | Simpler alternative rejected because |
|---|---|---|
| Time zone on push devices | No nudge at night where the member is (FR-026) | The budget's time zone is wrong for a member who travels |
| `budget.habits_since` | The streak starts with the feature (FR-039) | Without it, old transactions would give a streak nobody played for |
