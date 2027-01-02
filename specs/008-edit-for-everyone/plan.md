# Implementation Plan: Edit Incomes and Expenses for Everyone

**Branch**: `008-edit-for-everyone` (from `007-web-app`) | **Date**: 2027-01-02 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/008-edit-for-everyone/spec.md`

## Summary

Owner, Admin and Member may change anyone's incomes, personal lines and recorded expenses, except another person's private lines. The "only mine" checks repeated on the server become one shared rule. The web app lets editors choose and see whose item it is. Each item already stores its owner, so no table or column changes.

An existing leak is fixed first: a recurring expense on a private line is readable, and changeable, by everyone ([R5](./research.md)).

## Technical Context

**Language/Version**: TypeScript strict, Node.js 24.9+

**Primary Dependencies**: NestJS 12, Drizzle, Zod 4, React 19, React Router, TanStack Query, Tailwind. No new dependency

**Storage**: PostgreSQL. No schema change; one data correction of past history entries (R5). IndexedDB in the browser, unchanged

**Testing**: Jest and Supertest (server), Jest (shared), Vitest and Testing Library (web), Playwright at 375 and 1280 px

**Target Platform**: Browsers of spec 007

**Project Type**: Web app + API + shared package

**Performance Goals**: Own expense recorded in < 10 s (median); changes visible to others in < 5 s

**Constraints**: Private lines never reach another person; phone app versions in the field keep working; `mobile/` is not modified

**Scale/Scope**: 2–6 members; about 10 server checks, 8 web screens

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-checked after Phase 1 design. Constitution v3.0.0.*

| # | Principle | Status | How this plan complies |
|---|---|---|---|
| I | Money is exact | ✅ | No new calculation; every change keeps its author and gains the person concerned |
| II | Tested first | ✅ | The shared rule is written test-first; figures use the existing functions |
| III | Privacy | ✅ | One rule checked on each write; outsider, Viewer and private-line refusals tested; existing leak fixed (R5) |
| IV | Mobile-first | ✅ | Own quick-add unchanged: same chips, same steps; other people's lines only under "all lines" (R6) |
| V | Design system | ✅ | Existing components and tokens |
| VI | French first | ✅ | New sentences in `fr.json` and `en.json` |
| VII | Contract-first | ✅ | Optional fields added in `packages/shared`; old requests keep their meaning |
| VIII | Accessible | ✅ | Names are text and part of accessible names; keyboard and axe tests |
| IX | AI optional | N/A | No AI |
| X | Simplicity | ✅ | One function replaces repeated checks; no role, flag or dependency |

**Gate result: PASS**, before research and after design.

## Project Structure

### Documentation (this feature)

```text
specs/008-edit-for-everyone/
├── spec.md, plan.md, research.md, data-model.md, quickstart.md
├── contracts/rest-api.md
└── tasks.md
```

### Source Code (repository root)

```text
packages/shared/src/
├── domain/permissions.ts                   # the shared rule
└── contracts/{income,months}.ts            # optional person, person concerned
backend/
├── drizzle/0012_private_rule_history.sql   # data correction only
├── src/planning/application/               # incomes, lines, propagation, month view, history
├── src/tracking/application/               # transactions, recurring expenses, records
├── src/habits/application/use-cases/complete-review.ts
└── test/{planning,tracking,habits}/
web/
├── src/features/{planning,tracking,habits}/
├── src/routes/budgets/$budgetId/           # income, plan, tracking, recurring
└── e2e/us8-everyone.spec.ts
```

**Structure Decision**: The existing packages and folders. `mobile/` is only tested.

## Known effects on the phone app

- It reads the same `editable` flags, so its plan also opens other people's lines for changes. It offers the private switch there; the server refuses it.
- Its history says "son revenu" even when someone else changed it, and it shows no person concerned.
- These stay as they are until its retirement: only fixes go into `mobile/`.

## Complexity Tracking

No violation.
