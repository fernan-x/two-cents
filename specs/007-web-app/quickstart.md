# Quickstart: Two Cents on the Web

Validation guide for feature 007. Contracts: [API](contracts/rest-api.md), [browser](contracts/browser.md), [parity](contracts/parity.md). Data: [data-model.md](data-model.md).

The `web/` commands exist once the foundations are built.

## Prerequisites

- The backend running as in the root `README.md`, with migration `0011_web.sql` applied.
- In `backend/.env`: `WEB_ORIGIN=http://localhost:5173` and `APP_LINK_BASE_URL=http://localhost:5173`. This sends email links to the web app instead of the phone app.
- One budget with **Maëlle** (owner), **Fabien** (member) and a Viewer, and **Novembre 2026** from spec 003.
- For Apple sign-in, notifications on phones and installation: a public `https` address. Everything else works locally.

## Run

```bash
pnpm install
pnpm --filter two-cents-backend db:migrate
pnpm --filter two-cents-backend start:dev
pnpm --filter two-cents-web dev              # http://localhost:5173
```

As in production, with one origin: build with `pnpm --filter two-cents-web build`, then start the backend with `WEB_DIST_DIR=../web/dist` and `WEB_ORIGIN=http://localhost:3000`.

## Automated checks

```bash
pnpm --filter two-cents-web test
pnpm --filter two-cents-web e2e              # Chromium, WebKit, Firefox at 375 and 1280 px
pnpm --filter two-cents-backend test && pnpm --filter two-cents-backend test:e2e
pnpm --filter two-cents-mobile test          # the phone app is unaffected
pnpm -r lint && pnpm -r typecheck
```

## Manual scenarios

Do each at a phone width and a desktop width unless stated.

| # | Story | Steps | Expected |
|---|---|---|---|
| 1 | US1 | Sign in as Maëlle, open Novembre 2026 beside the phone app | Same figures, including −6,84 € with icon and text |
| 2 | US1 | Close the browser, reopen | Still signed in, figures at once |
| 3 | US1 | In the developer tools, look at cookies, IndexedDB and `localStorage` | No readable session secret |
| 4 | US1 | Open 4 tabs, wait for the access token to expire, reload them together, several times | Nobody is signed out |
| 5 | US1 | Sign out in one tab, press Back in another | Sign-in everywhere, no figure visible |
| 6 | US1 | Sign up with a new address, open the email from Mailpit | Confirmed in the browser, then invitation code, then create or join |
| 7 | US2 | Desktop, without the mouse: `N`, amount, label, line, Enter | Saved in under 10 s |
| 8 | US2 | Record offline in two tabs, close the browser, reopen online | Each transaction exactly once |
| 9 | US2 | Record offline, then sign out | Warning with the count; cancelling keeps everything |
| 10 | US2 | Sign out offline, reconnect, reload | Still signed out; the session is gone from the phone's list |
| 11 | US3 | Desktop: create Décembre from Novembre, edit 3 lines | Plan stays visible, totals follow the typing |
| 12 | US3 | Half-fill a line, resize across 1024 px both ways | Nothing typed is lost |
| 13 | US3 | Maëlle on the web and Fabien on the phone edit the same line | The second sees the newer value and chooses |
| 14 | US4 | Open an invitation without an account | Joined without reopening the link |
| 15 | US4 | As Fabien, open the address of a budget he is not in, then an invented one | Same "not found" screen |
| 16 | US5 | Drop a CSV and a spreadsheet on the import screens | Review first, nothing saved before |
| 17 | US5 | Share Novembre as image and PDF | Same figures, private lines only as "Privé" |
| 18 | US5 | As the Viewer, go through the app | No action that would be refused |
| 19 | US6 | Install on an iPhone and an Android phone, accept notifications, close a month | One notification without amount; it opens that month |
| 20 | All | Publish a new version while a form is half filled | Offer to reload comes after; nothing lost |
| 21 | All | Keyboard only, screen reader, 200% text, 320 px, dark mode, grayscale | Everything usable and understandable |

## Measuring

- **SC-003**: 5 participants, 10 transactions each, on a phone browser and on a keyboard: median under 10 s.
- **SC-004**: 20 loads on a mid-range phone over simulated 4G: headline numbers under 3 s the first time, under 1 s afterwards.
- **SC-006**: automated, 100 transactions offline across 2 tabs with interrupted sending: 100 on the server.
- **SC-009**: 5 participants plan a month on a computer: at least 4 finish without help.

## Results

Measured on 2 January 2027, on a Mac, with the built app served by the real backend.

**SC-004: met in simulation.** Time until the dashboard's figures are readable, already signed in, at 375 px with a processor slowed 4 times. To confirm on a real mid-range phone.

| Connection | First visit (median, worst) | Later visits (median, worst) |
|---|---|---|
| 4G: 9 Mbit/s, 170 ms, 20 loads | 2.77 s, 2.78 s (target 3 s) | 0.28 s, 0.30 s (target 1 s) |
| Poor: 1.4 Mbit/s, 150 ms, 10 loads | 3.93 s, 3.95 s | 0.28 s, 0.29 s |

A first visit downloads about 370 kB. Little margin is left: a new library in the main script would break the target.

**SC-007: met from the API to the web.** 20 changes by another member while the list was open: 20 of 20 within 5 s, median 1.3 s, worst 2.3 s. The change was sent with the request the phone app makes, not from a phone.

**First load**: the spreadsheet, PDF and picture tools and the scripts of Apple and Google stay out (`web/e2e/browsers.spec.ts`).

**SC-008**: `web/e2e/accessibility.spec.ts` opens every address of the parity list in light and dark: no violation of the WCAG 2.2 AA rules, no sideways scrolling at 320 px. `web/e2e/accessibility-large-text.spec.ts` does it with the browser's text at 200%. The screens were also looked at in grayscale: nothing is told by colour alone. Still to do by a person: VoiceOver or NVDA, and the keyboard on every screen (the main journeys are automated).

**FR-060**:

| Browser | Result |
|---|---|
| Chromium, WebKit, Firefox (Playwright, latest) | Every automated journey, at 375 and 1280 px |
| Too old | Told to update, in French and English; same when scripts are off |
| Real Safari, Edge, previous major versions, iPhone, iPad, Android | To do by hand |

**SC-003, SC-005, SC-009**: to do with participants.
