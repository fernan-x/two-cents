# Implementation Plan: Two Cents on the Web

**Branch**: `007-web-app` | **Date**: 2027-01-01 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/007-web-app/spec.md`

## Summary

A new React app in `web/` offers every existing feature, with the phone layout on small screens and new desktop layouts. It reuses `packages/shared` for every figure and schema, and the existing API. The backend gains cookie sessions for browsers, web sign-in with Apple, web push, and serves the built app so that everything shares one origin. The offline queue is redesigned for several tabs. The phone app is not modified until its retirement, which is the last step and needs the owner's go-ahead.

## Technical Context

**Language/Version**: TypeScript 6 (strict), React 19.3, Node 24.9+

**Primary Dependencies**: Existing: NestJS 12, Drizzle, Zod 4, TanStack Query 5, i18next, `xlsx`. **New in `web/`** (research R1–R3, R7, R11, R13): Vite 8, React Router 8, Tailwind CSS 4, shadcn/ui on Radix, `lucide-react`, `@fontsource-variable/geist`, `vite-plugin-pwa`, `idb`, `html-to-image`, `pdf-lib`. **New in `backend/`**: `web-push`

**Storage**: PostgreSQL 18, migration `0011_web.sql` (columns only, no new table). In the browser: IndexedDB, and one `HttpOnly` cookie

**Testing**: Vitest with Testing Library and `fake-indexeddb` (`web/`); Playwright with axe against the real backend; Jest and Supertest (backend)

**Target Platform**: Current and previous major Chrome, Safari, Edge, Firefox; Safari on iOS and iPadOS; Chrome on Android

**Project Type**: Web app + API + shared TypeScript package, with a phone app being retired

**Performance Goals**: Headline numbers < 3 s on a first signed-in visit, < 1 s afterwards; recording < 10 s (median); partner's change < 5 s

**Constraints**: Integer money; one implementation of each figure; no session secret readable by page code; no amount, label or name in addresses; phone app versions in the field keep working

**Scale/Scope**: 59 phone screens to cover ([parity list](contracts/parity.md)); 2–6 members; 320 px and wider

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-checked after Phase 1 design. Constitution v3.0.0.*

| # | Principle | Status | How this plan complies |
|---|---|---|---|
| I | Money is exact | ✅ | No new calculation; shared functions only; amounts stay strings of minor units |
| II | Tested first | ✅ | Shared domain unchanged; outbox ordering and the refresh grace rule are written test-first |
| III | Privacy | ✅ | `HttpOnly` cookie, origin check, CSP; browser data erased on sign-out and loss of access; push without amounts |
| IV | Mobile-first | ✅ | Phone layout first, desktop from 1024 px; "+" in the shell never waits for data, so the 10 s budget is kept |
| V | Design system | ✅ | Existing tokens become the Tailwind theme; default Tailwind colours removed; one `Amount` component |
| VI | French first | ✅ | Existing translation files copied; shadcn/ui strings moved to them |
| VII | Contract-first | ✅ | Web session and push schemas in `packages/shared`; phone requests and responses unchanged |
| VIII | Accessible | ✅ with a limit | Radix behaviours, keyboard tests, axe; darker text shades (R4). The shared PDF is still an image, as in spec 005 |
| IX | AI optional | N/A | No AI |
| X | Simplicity | ✅ | No server rendering, state library or form library; each dependency justified below |

**Gate result: PASS.**

## Project Structure

### Documentation (this feature)

```text
specs/007-web-app/
├── plan.md
├── research.md                 # R1–R16
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── rest-api.md             # session, push and link changes
│   ├── browser.md              # addresses, layouts, storage, service worker
│   └── parity.md               # every phone screen and its web counterpart
└── tasks.md                    # /speckit-tasks, not created here
```

### Source Code (repository root)

```text
web/                                       # NEW package "two-cents-web"
├── index.html, vite.config.ts, components.json
├── public/                                # icons, manifest images
├── e2e/                                   # Playwright
└── src/
    ├── main.tsx, router.tsx, sw.ts        # entry, routes, service worker
    ├── styles/theme.css                   # tokens as Tailwind theme, light and dark
    ├── i18n/                              # fr.json, en.json
    ├── auth/                              # API client, cookie refresh, tab lock, providers
    ├── storage/                           # IndexedDB: saved figures, outbox, erasure
    ├── components/ui/                     # shadcn/ui, only what is used
    ├── components/                        # Amount, Card, ProgressBar, charts, Keypad, Icon, forms
    ├── layout/                            # AppShell, side navigation, ResponsivePanel, quick-add button
    ├── features/                          # same names as mobile: budgets, dashboard, planning, tracking, habits, goals, mascot
    └── routes/                            # one file per screen, same paths as mobile

backend/
├── drizzle/0011_web.sql
└── src/
    ├── identity/presentation/http/        # web session interceptor, cookie refresh route
    ├── identity/application/use-cases/sessions.ts          # grace rule for browsers (R6)
    ├── identity/infrastructure/providers/ # second Apple client id
    ├── budgets/                           # push targets instead of Expo tokens
    └── shared-kernel/infrastructure/
        ├── http/                          # origin check, security headers, serving web/dist
        └── push/                          # Expo sender + web push sender behind PUSH_SENDER

packages/shared/src/contracts/             # auth.ts, push.ts: additions only
mobile/                                    # untouched until retirement
```

**Structure Decision**: `web/` mirrors the feature folders of `mobile/src`, so each ported file has an obvious source. Platform-free phone files are copied, not moved into a package: the phone app is frozen and will be deleted (R5). The backend serves the build, so one deployment gives one origin.

## Implementation order (for /speckit-tasks)

1. **Foundations**: package, theme, `Amount`, `Icon`, forms, shell and `ResponsivePanel`; shared source alias proven in build and tests (R2)
2. **Sessions**: web contracts, interceptor, cookie refresh, grace rule, origin check, security headers; API client with tab lock
3. **US1** (P1) with the link pages of US4: sign-in, sign-up, confirm, reset, invitation, onboarding, budget creation, sessions, dashboard
4. **US2** (P1): IndexedDB, outbox, quick add, receipts, service worker, offline start, sign-out warning
5. **US3** (P1): plan, line editor, incomes, month creation, closing
6. **US4** (P2): remaining links, return to the requested address, unsaved-changes guard, serving from the backend
7. **US5** (P2): the rest of the parity list, one feature at a time: transactions, tracking, recurring, members, settings, goals, review, mascot, imports, sharing
8. **US6** (P3): manifest, installation, web push, notification setting
9. Accessibility, browser matrix, measurements SC-001 to SC-009
10. **Retirement** (R16): only after the parity list is complete and the owner agrees

Steps 3 to 5 form the first useful release.

## Post-Design Constitution Re-check

- III: the refresh secret never reaches page code; push addresses are limited to known push services (R12) ✅
- IV: every route in `browser.md` has a phone and a desktop layout ✅
- VII: phone `AuthResult`, `RefreshRequest` and `PutPushDeviceRequest` accept what they accept today ✅
- X: no new table and no realtime server ✅

**Result: PASS.**

## Complexity Tracking

| Addition | Why needed | Simpler alternative rejected because |
|---|---|---|
| Tailwind CSS and shadcn/ui | Accessible dialogs, menus, selects and toasts; accepted by the owner | Hand-written focus handling for each is easy to get wrong (VIII) |
| Own outbox instead of TanStack's saved mutations | Several tabs share one store (FR-041) | The phone saves one blob; two tabs would overwrite each other's unsent expenses (R8) |
| Grace rule on refresh for browsers | Reloading during a refresh can lose the new cookie | Without it, an ordinary reload looks like theft and signs the member out (R6) |
| `web-push` | Notifications without Expo (FR-051) | Implementing the encryption by hand is riskier |
| `html-to-image`, `pdf-lib` | Image and PDF are both existing features | The browser's print dialog cannot produce a file to share |
| `idb` | Readable IndexedDB transactions | The raw event API makes the outbox harder to verify |
| PDF as an image (limits VIII) | Same choice as spec 005 | The preview page has the full text alternative |
