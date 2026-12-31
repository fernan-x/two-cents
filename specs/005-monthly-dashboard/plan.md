# Implementation Plan: Monthly Dashboard

**Branch**: `005-monthly-dashboard` (not created yet) | **Date**: 2026-12-31 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/005-monthly-dashboard/spec.md`

## Summary

The dashboard becomes the budget's home screen. A new pure module, `@two-cents/shared/domain/dashboard`, derives every figure from the 003 and 004 calculations. The backend serves them in one response per month, with trends apart. The app shows the saved copy at once and refreshes by polling with a cache tag. New stored data is small: a transfer mark per member and month, a recap preference, and a "recap queued" date. Reaching 1 second also requires changing app startup, which waits for the network today.

## Technical Context

**Language/Version**: TypeScript 6 (strict), Node 24.9+, React Native 0.88 (Expo SDK 58)

**Primary Dependencies**: Existing: NestJS 12, Drizzle, Zod 4, `@nestjs/outbox`, TanStack Query 5 with persistence, Expo Router, `react-native-svg`, `expo-sharing`, `expo-notifications`, fast-check. **New** (mobile only, research R11): `react-native-view-shot` 6.1.1, `expo-print` ~58.0.9

**Storage**: PostgreSQL 18, migration `0008_dashboard.sql` (2 tables, 1 column). On device: existing persisted cache; `Me` in secure storage

**Testing**: Jest and fast-check (shared, test-first), Jest with fakes (use cases), Supertest on Postgres (e2e), React Native Testing Library

**Target Platform**: iOS 17+, Android 10+; Linux container for the API

**Project Type**: Mobile app + API with a shared TypeScript package

**Performance Goals**: Headline numbers < 1 s from launch with saved data (95%); partner's change < 5 s; dashboard p95 < 300 ms; `304` < 50 ms

**Constraints**: Integer money; one implementation of each figure; private lines only as totals; no amounts in push, logs or analytics; older app versions keep working

**Scale/Scope**: 2–6 members, 80 lines and 300 transactions a month; 6 routes, 1 home screen, 2 sheets, 1 settings row

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-checked after Phase 1 design.*

| # | Principle | Status | How this plan complies |
|---|---|---|---|
| I | Money is exact | ✅ | `bigint` and permille only; shared savings use the existing remainder rule; transfer ticks recorded in history |
| II | Tested first | ✅ | `domain/dashboard` test-first, with property tests against an independent oracle; offline figures use the same function |
| III | Privacy | ✅ | Server-side redaction, JSON leak test on both reads; saved data erased on sign-out and loss of access; push without amounts; new data in the GDPR export |
| IV | Mobile-first | ✅ | "+" is drawn by the layout and never waits for figures, so the 10 s recording budget is kept (SC-007); sheets, haptic on "Transfer done" |
| V | Design system | ✅ | Existing tokens, cards and amount component; 3 chart shapes added as shared components |
| VI | French first | ✅ | All text through i18n; `Intl` formats |
| VII | Contract-first | ✅ | New `contracts/dashboard.ts`; additive only; no enum extended (R8) |
| VIII | Accessible | ✅ with a limit | Text alternatives, icon + text states. The shared PDF is an image (see Complexity Tracking) |
| IX | AI optional | N/A | No AI |
| X | Simplicity | ✅ | No chart library, job, realtime server or stored alerts; 2 dependencies justified (R11) |

**Gate result: PASS.**

## Project Structure

### Documentation (this feature)

```text
specs/005-monthly-dashboard/
├── plan.md
├── research.md          # R1–R14
├── data-model.md
├── quickstart.md
├── contracts/rest-api.md
└── tasks.md             # /speckit-tasks, not created here
```

### Source Code (repository root)

```text
packages/shared/
├── src/contracts/dashboard.ts             # NEW; outbox.ts + month.closed; errors.ts + NOT_CONTRIBUTING
├── src/domain/dashboard/                  # NEW: compute, alerts, expected, trends, breakdown, sharing
└── test/dashboard/                        # unit, property, Novembre 2026 fixture

backend/
├── drizzle/0008_dashboard.sql
├── src/dashboard/                         # NEW module
│   ├── application/                       # get-dashboard, get-trends, transfers, recap-preference, views
│   ├── infrastructure/                    # repositories, export contributor
│   └── presentation/http/dashboard.controller.ts
├── src/planning/                          # close: set recap_queued_at and publish; import: set it
├── src/budgets/infrastructure/notifications/   # month.closed push
└── test/dashboard/*.e2e-spec.ts           # + authz route cases

mobile/src/
├── app/(app)/budgets/[budgetId]/index.tsx      # becomes the dashboard, ?month=
├── app/(app)/budgets/[budgetId]/breakdown.tsx  # sheet
├── app/(app)/budgets/[budgetId]/share.tsx      # preview and share
├── app/_layout.tsx, auth/bootstrap.ts, auth/secure-storage.ts   # start from saved session (R5)
├── components/charts/                     # progress bar, paired bars, month bars
└── features/
    ├── dashboard/                         # queries, sections, header menu, local recomputation
    └── tracking/persist.ts                # wider list, constant buster (R6)
```

**Structure Decision**: Same layout as 001–004. The dashboard is its own backend module: it reads planning and tracking through their repository ports, and neither depends on it. Transfer writes go through planning's `MonthWriter`.

## Implementation order (for /speckit-tasks)

1. Shared: figures, private aggregates, property tests; contracts; migration
2. **Startup and saved data** (R5, R6): blocks US1; test the upgrade and offline cold start first
3. **US1** (P1): dashboard route, tag, redaction and leak test; header, headline numbers, view switch, menu
4. **US2** (P1): no-plan state and one-tap creation
5. **US3**: expected payments, alerts, envelopes
6. **US4**: transfer routes, tick, difference
7. **US5**: breakdown functions and sheet
8. **US6**: groups, categories, unplanned, savings, recent
9. **US7**: past months, final figures, trends
10. **US8**: redaction for sharing, preview, image, PDF
11. **US9**: preference, close hook, push, deep link
12. GDPR export, accessibility pass, SC-001 and SC-007 measurements

## Post-Design Constitution Re-check

- I, II: every amount in the contract is a string of minor units and has a shared function ✅
- III: `privates` carries totals only; tags contain no personal data beyond the membership id ✅
- IV: no dashboard request blocks "+" ✅
- VII: history uses existing enum values; 003 and 004 responses are unchanged ✅
- X: 2 tables and 1 column; nothing derived is stored ✅

**Result: PASS.**

## Complexity Tracking

| Addition | Why needed | Simpler alternative rejected because |
|---|---|---|
| Startup change in `auth/` | SC-001 cannot depend on two network calls | Saving only the dashboard leaves the splash screen waiting |
| `react-native-view-shot`, `expo-print` | Image and PDF are both requested (FR-027) | Nothing installed can capture a view or write a PDF |
| PDF as an image (limits VIII) | One layout guarantees both formats match | An HTML layout gives readable text but must be kept identical by hand; the preview screen has the full text alternative |
| `privates` aggregates | Same projection for both partners (R2) | 003/004 aggregates cannot express max(planned, actual) per line |
