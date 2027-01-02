---

description: "Task list for 007-web-app"
---

# Tasks: Two Cents on the Web

**Input**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md)

**Tests**: Included. Sessions and the outbox are written test-first (plan, Principle II), new routes get refusal tests (Principle III), and each story ends with browser tests.

**Format**: `[ID] [P?] [Story]`. **[P]**: can run in parallel (other files, no unfinished dependency). R1–R16 refer to research.md.

**Short paths**: `B/` = `/budgets/:budgetId/`, `M/` = `B/months/:monthStart/`. Web screens go in `web/src/routes/` under the same path as their phone file in `mobile/src/app/`. Example: `mobile/src/app/(app)/settings/profile.tsx` becomes `web/src/routes/settings/profile.tsx`, and `[budgetId]` becomes `$budgetId`.

## Porting rules (every task that says "port")

1. Read the phone file first. Add each action found there to "Actions" in `contracts/parity.md`.
2. Keep behaviour, permissions, wording and translation keys. Do not change `mobile/`.
3. Copy platform-free files with their tests and adapt the imports. Rewrite screens with the web components.
4. Use the phone layout below 1024 px and the "Desktop layout" of `contracts/parity.md` from 1024 px.
5. Use tokens, `Amount` and translated text only.
6. Tick the boxes in `contracts/parity.md` once checked at 375 and 1280 px.

---

## Phase 1: Setup

- [X] T001 On branch `007-web-app`, remove the Sync Impact Report comment from `.specify/memory/constitution.md`
- [X] T002 Create the `two-cents-web` package: `web/package.json` (scripts `dev`, `build`, `preview`, `lint`, `typecheck`, `test`, `e2e`), strict `web/tsconfig.json`, `web/index.html`, `web/src/main.tsx`, `web/vite.config.ts` with `/v1` forwarded to port 3000, `web/eslint.config.js` with hooks and accessibility rules; add `web` to `pnpm-workspace.yaml`
- [X] T003 Resolve `@two-cents/shared/*` to its TypeScript source in `web/vite.config.ts` and `web/tsconfig.json`; prove it with `web/src/shared-alias.test.ts` and a production build importing `contracts` and `domain` (R2, to verify). If it fails, stop and revise R2
- [X] T004 [P] Configure Vitest, Testing Library, `fake-indexeddb` and axe in `web/vitest.config.ts` and `web/test/setup.ts`
- [X] T005 [P] Configure Playwright in `web/playwright.config.ts`: Chromium, WebKit and Firefox at 375 and 1280 px, backend and test database started by `web/e2e/support/server.ts`, household and Novembre 2026 created by `web/e2e/support/seed.ts`. *The server is `backend/test/support/browser-server.ts`, beside the test helpers it reuses.*
- [X] T006 Write `web/src/styles/theme.css` from `mobile/src/constants/theme.ts`: light and dark variables, the text shades of R4, spacing, radii, shadow, Geist, default Tailwind colours removed; add `web/src/styles/contrast.test.ts` failing on any text pair under 4.5:1
- [X] T007 Set up shadcn/ui on Radix in `web/components.json` and add dialog, sheet, dropdown-menu, select, tabs, tooltip, popover, checkbox, switch and toast to `web/src/components/ui/`, using only our theme variables and translated labels. *Done with dropdown-menu, switch, checkbox and toast; dialog and sheet are one component in `web/src/layout/responsive-panel.tsx`. Select, tabs, tooltip and popover are added when a screen needs them.*

## Phase 2: Foundations (block every story)

### Backend: sessions, migration, headers

- [X] T008 Add `WebTokens`, `WebAuthResult` and `WebRefreshResponse` to `packages/shared/src/contracts/auth.ts`, `PutWebPushRequest` (`endpoint`: https URL, max 2048; `keys { p256dh, auth }`; optional `timeZone`) and `WebPushKey` to `push.ts`, `ORIGIN_NOT_ALLOWED` to `errors.ts`; rebuild the package
- [X] T009 Generate `backend/drizzle/0011_web.sql` from `backend/src/shared-kernel/infrastructure/db/schema/identity.ts` and `budgets.ts`: `apple_client_id` (text, nullable) on `auth_identities` and `pending_links`; on `push_device`, `expo_push_token` nullable, `web_endpoint` (text, nullable, unique), `web_p256dh` and `web_auth` (text, nullable), `push_platform` gains `web`; check "exactly one of `expo_push_token` and `web_endpoint` is set; the two keys are set if and only if `web_endpoint` is", without naming the new enum value. Test on existing rows in `backend/test/web/migration.e2e-spec.ts`
- [X] T010 [P] Add `WEB_ORIGIN`, `WEB_DIST_DIR`, `APPLE_SERVICES_ID`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` to `backend/src/shared-kernel/infrastructure/config/env.ts` and `backend/.env.example`, all optional
- [X] T011 [P] Write failing tests for the refresh table of `data-model.md` in `backend/src/identity/application/use-cases/web-refresh.spec.ts`: current, previous at 60 s, previous after 60 s, unknown, and a previous token always refused for `ios` and `android`
- [X] T012 Implement the grace rule in `backend/src/identity/domain/entities/session.ts` and `backend/src/identity/application/use-cases/sessions.ts` (T011 passes, existing session tests unchanged)
- [X] T013 [P] Write failing `backend/test/web/web-session.e2e-spec.ts`: cookie attributes, no `refreshToken` in any web answer, refresh, logout when the session is already over, wrong or missing `Origin` or header refused with 403, phone requests answered exactly as before without a cookie
- [X] T014 Implement `backend/src/identity/presentation/http/web-session.interceptor.ts` (six sign-in routes), `web-session.controller.ts` (`POST auth/web/refresh`, `POST auth/web/logout`) and `backend/src/shared-kernel/presentation/web-origin.guard.ts` per `contracts/rest-api.md`; update `backend/test/route-coverage.e2e-spec.ts` (T013 passes)
- [X] T015 Add `Cache-Control: no-store` on `/v1` while keeping `ETag` revalidation, and `nosniff`, in `backend/src/shared-kernel/infrastructure/http/configure-app.ts`, with a test in `backend/test/web/headers.e2e-spec.ts`

### Web: shared building blocks

- [X] T016 [P] Copy `mobile/src/i18n/fr.json` and `en.json` to `web/src/i18n/`, add `web/src/i18n/index.ts` using the browser language (French by default), and a test that both files have the same keys
- [X] T017 [P] Port to `web/src/components/`: `amount.tsx`, `avatar.tsx`, `icon.tsx` (on `lucide-react`), `ui.tsx` (Card, IconBubble, ProgressBar, HeroCard, ListRow…) and `charts/`, with their tests and text alternatives
- [X] T018 [P] Port `mobile/src/components/form/` to `web/src/components/form/`: labelled fields, errors announced and focused, password managers and autofill supported
- [X] T019 [P] Create `web/src/components/dialogs.tsx`: promise-based confirm, choice and message dialogs replacing `Alert` and `ActionSheetIOS`, with tests for Escape and focus return
- [X] T020 Create `web/src/layout/responsive-panel.tsx`: sheet below 1024 px, dialog or side panel above, draft state owned by the caller; test that crossing 1024 px keeps typed text
- [X] T021 Create `web/src/storage/db.ts` and `app-state.ts`: IndexedDB `two-cents` version 1 with stores `app`, `queries`, `outbox` and the keys of `data-model.md`; when it cannot be opened, memory storage and an `isPersistent` flag; test both
- [X] T022 Create `web/src/storage/erase.ts` implementing the erasure table of `data-model.md`, with one test per row
- [X] T023 [P] Create `web/src/auth/tabs.ts`: `BroadcastChannel('two-cents')` messages and the `tc-refresh` and `tc-sync` locks, with tests
- [X] T024 Port `mobile/src/auth/api-client.test.ts` and write failing tests in `web/src/auth/session.test.ts`: one refresh for several tabs, offline is not signed out, sign-out offline finished later, session ended
- [X] T025 Port `mobile/src/auth/api-client.ts`, `auth-store.tsx`, `bootstrap.ts` and `token-store.ts` to `web/src/auth/` with cookie refresh, `signOutPending` and `device.ts` naming the browser, e.g. "Safari sur iPhone" (T024 passes)
- [X] T026 Create `web/src/router.tsx` with one lazily loaded entry per address of `contracts/parity.md`, signed-in and signed-out guards, "not found" and error screens, page titles, focus on the title after navigation
- [X] T027 Create `web/src/layout/app-shell.tsx`, `side-nav.tsx` and `budget-switcher.tsx`: header and menu below 1024 px, permanent side navigation with the eight destinations above, "skip to content", safe areas, place for "+" and banners; test both widths and role-based items

**Checkpoint**: an empty shell runs in every browser; the phone app's tests still pass

---

## Phase 3: US1 — Sign in and see the month (P1) 🎯

**Goal**: sign in or sign up in a browser and read the dashboard.

**Independent test**: quickstart scenarios 1 to 6.

### Sign-in

- [X] T028 [P] [US1] Extend `backend/src/identity/infrastructure/providers/providers.spec.ts` and `backend/test/provider-linking.e2e-spec.ts`: both Apple audiences accepted, others refused, exchange and revocation use the stored client (null = bundle id)
- [X] T029 [US1] Accept `APPLE_SERVICES_ID` in `apple-identity-verifier.ts` and `apple-code-exchanger.ts`, and store `apple_client_id` through `auth-identity.ts`, `pending-link.ts`, `sign-in-with-provider.ts`, `link-identity.ts` and `account-deletion.ts` in `backend/src/identity/` (T028 passes)
- [X] T030 [US1] Port `mobile/src/app/(auth)/` `welcome`, `login`, `sign-up`, `forgot-password` and `link-account` to `web/src/routes/`, keeping the requested address when it starts with a single `/`
- [X] T031 [US1] Create `web/src/auth/providers/google.ts` and `apple.ts` (pop-up), loaded only on sign-in and confirmation screens, hidden when not configured; port `provider-buttons.tsx`
- [X] T032 [US1] Port `mobile/src/app/l/` `confirm`, `reset` and `link` and `components/invalid-link-screen.tsx` to `web/src/`; remove the token from the address bar once read
- [X] T033 [US1] Port `mobile/src/app/i/[code].tsx`, `onboarding/choose`, `onboarding/join-code` and `features/budgets/pending-invite.ts` to `web/src/`; the invitation survives sign-up without reopening the link
- [X] T034 [US1] Port `mobile/src/features/budgets/` (API, keys, access, roles, components, tests), then `budgets/new`, `budgets/picker` with "Recently deleted", and the `/` redirect to the last budget
- [X] T035 [US1] Port `settings/index` and `settings/sessions`, `unconfirmed-email-banner.tsx` and the sign-out action to `web/src/`; a sign-out empties every tab, including pages restored by Back

### Dashboard

- [X] T036 [US1] Port the platform-free files of `mobile/src/features/dashboard/` and its queries with 2-second refresh while visible, `ETag`, and last update time to `web/src/features/dashboard/`, with their tests
- [X] T037 [US1] Create `web/src/storage/saved-queries.ts`: same saved queries as `mobile/src/features/tracking/persist.ts`, 7-day limit, one record per query with its `budgetId`; test restoring and expiry
- [X] T038 [US1] Port month header, headline, figures, view switch, no-plan card, transfer row and alerts to `web/src/features/dashboard/`, with their tests
- [X] T039 [P] [US1] Port envelopes, groups, unplanned, savings, recent and trends sections to `web/src/features/dashboard/`, with their tests
- [X] T040 [US1] Port `B/` (index), `B/breakdown` and `B/menu` to `web/src/routes/`: one column, 2 from 1024 px, 3 from 1440 px; breakdown in a side panel
- [X] T041 [US1] Write `web/e2e/us1.spec.ts`: scenarios 1 to 6, with every dashboard amount compared to the API and shared functions (SC-002), several tabs reloading at token expiry, keyboard only, axe in light and dark

**Checkpoint**: a household can read its month from any browser

---

## Phase 4: US2 — Record an expense in seconds (P1)

**Goal**: quick add by thumb or keyboard, online or not.

**Independent test**: quickstart scenarios 7 to 10.

- [X] T042 [P] [US2] Write failing `web/src/storage/outbox.test.ts`: order within a scope, refused record blocking only its scope, network failure kept waiting, no double sending with two tabs, 100 records with interrupted sending, other member's records never sent
- [X] T043 [US2] Implement `web/src/storage/outbox.ts` and `outbox-sender.ts`: fields, kinds and states of `data-model.md`, `format` 1, the phone's retry delays, persistent storage requested at the first unsent change (T042 passes)
- [X] T044 [US2] Port the platform-free files of `mobile/src/features/tracking/` with their tests, replacing saved mutations by the outbox in `web/src/features/tracking/mutations.ts`; waiting changes show in lists and totals of every tab
- [X] T045 [US2] Port `amount-keypad.tsx`, `quick-add-form.tsx` and `quick-add-button.tsx` to `web/src/features/tracking/` and `B/transactions/new` to `web/src/routes/`, with their tests; the keypad also accepts typed `12,5` and `12.5`; Enter saves except in the note; visible confirmation
- [X] T046 [P] [US2] Create `web/src/features/tracking/receipts.ts`: camera or file, drop area on desktop, resized to 1600 px at most, JPEG 0.7, metadata removed; clear message when the file is not a readable image
- [X] T047 [US2] Add the `N` shortcut in `web/src/layout/shortcuts.ts`, ignored while typing, with a setting to turn it off in `web/src/routes/settings/index.tsx`
- [X] T048 [US2] Port `sync-banner.tsx`, `offline-banner.tsx`, `use-sync-state.ts` and `B/transactions/pending` to `web/src/`, always showing the number of unsent changes, and a notice when storage is not persistent
- [X] T049 [US2] Warn in `web/src/auth/sign-out.ts` before signing out with unsent changes, with the count, and before another member signs in over them (FR-042)
- [X] T050 [US2] Create `web/src/sw.ts` and configure `vite-plugin-pwa` in `web/vite.config.ts`: app files stored, never `/v1`, every page address opens offline; `web/src/layout/update-prompt.tsx` offers a new version, never over a form with typed text
- [X] T051 [US2] Write `web/e2e/us2.spec.ts`: scenarios 7 to 10, 100 offline transactions over two tabs (SC-006), closed month and deleted line at sync, storage unavailable

**Checkpoint**: expenses can be recorded anywhere, exactly once

---

## Phase 5: US3 — Plan the month on a large screen (P1)

**Goal**: create, edit, activate and close a month comfortably.

**Independent test**: quickstart scenarios 11 to 13.

- [X] T052 [US3] Port the platform-free files of `mobile/src/features/planning/` (except `import/`) with their tests to `web/src/features/planning/`
- [X] T053 [US3] Port `amount-field`, `formula-input`, `split-picker`, `sub-items-editor`, `summary-header`, `overrun-badge`, `private-row`, `conflict-dialog` and `scope-sheet` to `web/src/features/planning/`, with their tests
- [X] T054 [US3] Port `M/` (index) to `web/src/routes/`: phone layout below 1024 px; above, `web/src/features/planning/plan-table.tsx` with one column per member, fixed line names, "what's left" always visible, and no page-wide scrolling with 6 members
- [X] T055 [US3] Port `M/line` to `web/src/routes/`, in a side panel beside the plan, with totals updating while typing
- [X] T056 [P] [US3] Port `M/income` and `M/history` to `web/src/routes/`
- [X] T057 [P] [US3] Port `B/months` and `B/months/new` to `web/src/routes/`
- [X] T058 [US3] Create `web/src/layout/unsaved-guard.ts` asking before leaving a form with typed changes, by link, Back or closing the tab; use it in every form (`web/src/layout/unsaved-guard.tsx`; forms used before signing in, and those with choices only, do not ask)
- [X] T059 [US3] Write `web/e2e/us3.spec.ts`: scenarios 11 to 13, two members editing the same line, update within 5 seconds, resizing with a half-filled form, 6 members at 1024 px

**Checkpoint**: first useful release (US1, US2 and US3)

---

## Phase 6: US4 — Links and addresses (P2)

**Goal**: every link works in a browser, in production conditions.

**Independent test**: quickstart scenarios 14 and 15.

- [X] T060 [P] [US4] Write failing `backend/test/web/serving.e2e-spec.ts`: page served for app addresses, `/l/*` and `/i/*`; `/v1` and `/.well-known` untouched; security headers and cache rules of R14; today's pages kept when `WEB_DIST_DIR` is empty
- [X] T061 [US4] Implement `backend/src/shared-kernel/infrastructure/http/web-app.ts` and use it in `configure-app.ts`; add the web build to `backend/dockerfile` (T060 passes)
- [X] T062 [P] [US4] Port `l/cancel-deletion` and `pending-deletion` to `web/src/routes/`
- [X] T063 [US4] Check every address in `web/src/router.tsx`: reload, Back, Forward and bookmark work; no amount, label, name or search text in it; same "not found" for an unknown and a forbidden budget. Record it in `web/src/router.test.tsx`
- [X] T064 [US4] Write `web/e2e/us4.spec.ts` against the build served by the backend: scenarios 14 and 15, email links read from the test mailbox (the same mails Mailpit would show), sign-in returning to the requested address, content security policy without violation

---

## Phase 7: US5 — Every other feature (P2)

**Goal**: complete the parity list.

**Independent test**: quickstart scenarios 16 to 18 and the parity list.

- [X] T065 [US5] Port `M/transactions` and `B/transactions/:txnId` with filters, search (never in the address), receipts and the 10-second undo to `web/src/routes/`; list and detail side by side
- [X] T066 [P] [US5] Port `M/tracking` and `M/envelope/:lineId` with `tracking-cards.tsx` (balances, vouchers, "paid as planned") to `web/src/`
- [X] T067 [P] [US5] Port `B/recurring` and `B/recurring/edit` to `web/src/routes/`, side by side
- [X] T068 [P] [US5] Port `B/transactions/import` and its review with `features/tracking/csv/` to `web/src/`, with file choice and drop; nothing saved before confirmation
- [X] T069 [P] [US5] Port `B/months/import` and its preview with `features/planning/import/` to `web/src/`, `xlsx` loaded only there; unsupported files refused with the supported formats
- [X] T070 [P] [US5] Port `B/months/templates` and `B/months/categories` to `web/src/routes/`
- [X] T071 [P] [US5] Port `B/members`, `B/members/:membershipId`, `B/members/invite`, `B/members/history` and `B/income` to `web/src/routes/`; copy and share of the invitation link
- [X] T072 [P] [US5] Port `B/settings` and `B/settings/delete` to `web/src/routes/`
- [X] T073 [P] [US5] Port `settings/profile`, `settings/security` (without app lock), `settings/export` and `settings/delete-account` to `web/src/routes/`
- [X] T074 [P] [US5] Port `features/goals/`, `B/goals`, `B/goals/edit` and `B/goals/history` to `web/src/`, with their tests
- [X] T075 [P] [US5] Port `features/mascot/` (without `app-icon.ts`) and `B/mascot` to `web/src/`, with still poses when motion is reduced, celebrations of 3 seconds at most, and empty states
- [X] T076 [P] [US5] Port the streak card, "nothing spent today" (through the outbox) and `habit-settings.tsx` to `web/src/features/habits/`, and `recap-setting.tsx`, `recap-line.tsx` to `web/src/features/dashboard/`, with their tests
- [X] T077 [US5] Port `M/review` with `use-review.ts` and `review-parts.tsx` to `web/src/`, with their tests
- [X] T078 [P] [US5] Port `B/share` and `summary-card.tsx` to `web/src/`; create `web/src/features/dashboard/share-files.ts` with PNG, one-page PDF, system share or download; check the capture in Safari (R11, to verify)
- [X] T079 [US5] Write `web/e2e/us5.spec.ts`: scenarios 16 to 18, a Viewer on every screen, private lines never detailed in the other member's pages or the shared summary
- [X] T080 [US5] Compare every phone file with `contracts/parity.md`, complete missing actions, and tick all remaining boxes except notifications

**Checkpoint**: everything the phone app does, except notifications

---

## Phase 8: US6 — Installation and notifications (P3)

**Goal**: open it like an app and receive reminders.

**Independent test**: quickstart scenario 19, which needs a public `https` address.

- [X] T081 [P] [US6] Add the manifest to `web/vite.config.ts` and icons made from `mobile/assets/images/icon.png` to `web/public/`, including a maskable and an Apple touch icon
- [X] T082 [P] [US6] Write failing `backend/test/web/web-push.e2e-spec.ts` and unit tests in `backend/src/shared-kernel/infrastructure/push/web-push-sender.spec.ts`: register, replace, unregister, deletion with the session, refusal of `http`, private and unknown hosts, gone subscriptions deleted, no amount in messages, phones still served by Expo
- [X] T083 [US6] Implement `web-push-sender.ts` and a sender choosing by device in `backend/src/shared-kernel/infrastructure/push/`; replace Expo token lists by push targets in `backend/src/shared-kernel/application/ports.ts`, `budgets/domain/ports/repositories.ts`, `budget-notifications.handler.ts`, `send-nudges.ts` and `recurring.ts`, and give the "skipped" notification its budget's address (T082 passes)
- [X] T084 [US6] Implement `PUT /v1/me/push-devices/web` and `GET /v1/push/web-key` in `backend/src/budgets/presentation/http/`, limited to known push services (R12); add browser devices to the data export and the route coverage test
- [X] T085 [US6] Create `web/src/features/notifications/`: permission asked only after the member's action, state shown in settings, explanation for browsers without support and for iPhone before installation, removal on sign-out; handle `push` and `notificationclick` in `web/src/sw.ts`
- [ ] T086 [US6] Write `web/e2e/us6.spec.ts` for the manifest, the setting states and the notification click opening the right screen; then do scenario 19 on an iPhone and an Android phone. *Written and passing (the click is tested in `web/e2e/us6-worker.spec.ts`, with the full Chromium); scenario 19 still needs a public `https` address and real phones*

---

## Phase 9: Polish and measurements

- [ ] T087 [P] Show a French message in unsupported browsers from `web/index.html`, and check the browsers of FR-060 by hand, recording results in `specs/007-web-app/quickstart.md` *The message is written and tested in the three engines; the browsers themselves are to check by hand*
- [ ] T088 Accessibility pass on every screen of `contracts/parity.md`: VoiceOver or NVDA, keyboard only, 200% text, 320 px, grayscale, dark mode (SC-008); fix in `web/src/`. Decide on axe's `label-content-name-mismatch` (WCAG 2.5.3) on the dashboard: links that carry an amount are named "… euros" while "€" is shown; the US1 to US3 scans left out the `wcag21a` tag and did not see it *Done: every screen with axe, 320 px, 200% text, dark and grayscale; no rule is left out, the amount links now hold "euros" as hidden text like `Amount`. Left: VoiceOver or NVDA, and the keyboard on every screen*
- [X] T089 [P] Measure SC-004 and SC-007 and check that `xlsx`, `pdf-lib`, `html-to-image` and sign-in scripts stay out of the first load; record in `specs/007-web-app/quickstart.md`
- [ ] T090 Measure SC-003, SC-005 and SC-009 with participants and record in `specs/007-web-app/quickstart.md`
- [X] T091 [P] Extend `backend/test/privacy.e2e-spec.ts`: no cookie, token, push address, amount or label in logs for the new routes
- [X] T092 [P] Update `README.md` with the web app: setup, `.env` values, tests, and how email links choose between web and phone
- [ ] T093 Run `pnpm -r lint`, `pnpm -r typecheck`, every test suite and all scenarios of `specs/007-web-app/quickstart.md`; write `specs/007-web-app/handoff.md` *Suites, lint and typecheck pass and `handoff.md` is written; the scenarios by hand remain*

---

## Phase 10: Retire the phone app — STOP: needs the owner's explicit agreement

Do not start this phase as part of "implement everything". See R16.

- [ ] T094 Show the completed `specs/007-web-app/contracts/parity.md` to the owner, get their agreement and a date, and record both in `specs/007-web-app/handoff.md`
- [ ] T095 Add a notice with the web address and the number of unsent transactions to `mobile/src/app/(app)/_layout.tsx`, still sending them; publish this last phone version
- [ ] T096 Email members with a phone session, in their language, from `backend/src/identity/infrastructure/mail/`
- [ ] T097 At least 90 days after that version, and after a second agreement, remove `mobile/`, the Expo sender, the app link files and the store links from `backend/src/shared-kernel/infrastructure/`, and update `README.md` and the constitution

---

## Dependencies

- **Setup → Foundations → stories.** T003 comes before any other web code. T008 and T009 come before the other backend tasks.
- **US1** needs only the foundations. **US2** needs US1's budgets and saved figures (T034, T037). **US3** needs T034; it can be built beside US2.
- **US4** needs US1's link screens. T061 can be built any time after the foundations.
- **US5**: T065 and T066 need US2; T070, T069 and T077 need US3; T077 also needs T076; T078 needs the dashboard; T071, T072, T073, T074 and T075 need only US1. T080 comes last.
- **US6** needs the service worker (T050) and the settings of T076.
- **Retirement** needs every box of the parity list, and the owner.

## Parallel examples

- **Foundations**: T012 and T014 (backend) beside T016, T017, T018 and T019 (web)
- **US1**: T029 (backend), T030 and T039
- **US2**: T042 and T046
- **US3**: T056 and T057, once T053 is done
- **US4**: T060 and T062
- **US5**: T067, T068, T070, T071, T073 and T074
- **US6**: T081 and T083

Tasks in parallel may all touch `web/src/router.tsx` and `contracts/parity.md`: merge those lines one task at a time.

## Implementation strategy

1. **Smallest demo**: Setup, Foundations and US1. The month can be read from any browser.
2. **First useful release**: add US2 and US3. Try it with a real household before going on.
3. **Invitations by link in production**: US4, once there is a domain.
4. **Parity**: US5, one feature at a time, each usable when done.
5. **Installation and notifications**: US6.
6. **Retirement**: only when the owner says so.

Each checkpoint is a good moment to commit and open a pull request. The phone app keeps working throughout.
