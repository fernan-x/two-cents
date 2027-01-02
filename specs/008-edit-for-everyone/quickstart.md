# Quickstart: Check the Feature

## Setup

```sh
pnpm install --frozen-lockfile
pnpm --filter @two-cents/shared build
docker compose up -d
```

People used: Fabien (Owner), Maëlle (Member), Victor (Viewer), Olivia (outside the budget).

## Automated checks

```sh
pnpm -r lint && pnpm -r typecheck
pnpm --filter @two-cents/shared test
pnpm --filter two-cents-backend test && pnpm --filter two-cents-backend test:e2e
pnpm --filter two-cents-web test && pnpm --filter two-cents-web e2e
pnpm --filter two-cents-mobile test
```

## Scenarios

| # | Do | Expect |
|---|---|---|
| 1 | Fabien adds Maëlle's salary, 2 000,00 € | listed under Maëlle; proportional lines divided again |
| 2 | Fabien confirms Maëlle's carried-over incomes | the month no longer waits for Maëlle |
| 3 | Maëlle changes Fabien's income | accepted; history: "Maëlle a modifié le revenu de Fabien de … à …" |
| 4 | Fabien deletes Maëlle's income | asked first, with Maëlle's name |
| 5 | Fabien adds and changes a personal line of Maëlle | only Maëlle's figures change; no private switch |
| 6 | Maëlle has a private line; Fabien reorders Maëlle's other lines | works; the private line is neither moved nor mentioned |
| 7 | Maëlle makes January's line private; Fabien changes December's "from this month on" | January's private line is unchanged |
| 8 | Maëlle makes a line private while Fabien edits it | refused with a reason; the details leave the screen |
| 9 | Fabien taps "+" and records their own expense | same screens and steps as before |
| 10 | Fabien picks "Sport · Maëlle" under "all lines" | Maëlle proposed as payer; can be changed |
| 11 | Offline, Fabien records on a line Maëlle then makes private | kept in "À résoudre" with the reason |
| 12 | Maëlle has a recurring expense on a private line | absent from Fabien's list, history and export |
| 13 | Victor tries each change; Olivia too | refused; Victor sees no controls |
| 14 | Any change in a closed month | refused for everyone |
| 15 | Both change the same income | the second is asked which to keep |

## With people

- SC-001: one editor prepares a month for two in under 10 minutes.
- SC-005: own expense still under 10 seconds (median).
- SC-006: at least 4 of 5 participants say whose income they are changing before saving.

## Results

Measured on 2027-01-02, on one computer (macOS).

| Check | Result |
|---|---|
| Shared rules | 395 passed |
| Server | 466 end-to-end, 108 unit, 4 integration passed |
| Web components | 446 passed |
| Browsers (Chromium, Firefox, WebKit, phone and desktop sizes) | 451 passed, 71 skipped on purpose (the accessibility pages run in Chromium only; some journeys need a keyboard) |
| Keyboard alone (added after the full run) | passed in Chromium and Firefox; not run in WebKit |
| Phone app, unchanged | 215 passed |
| Types and lint | clean for shared, server and web |

- Scenarios 1 to 12 and 15 are played in `web/e2e/us8-everyone.spec.ts`, except 7 (server tests only) and 9 (covered by `web/e2e/us2.spec.ts`, whose steps did not change). 13 and 14 are checked by the server tests; the browser test also checks that a viewer has no control.
- Accessibility: the income page, someone else's line and a new line for someone else were checked light, dark and with 200% text, at 375 and 1280 px.
- "With people" (SC-001, SC-005, SC-006) and a screen reader: **not done**, they need the owner.

### Effects on the phone app

Found by reading its code, not by running it on a phone. It gets the same permissions from the server, so without an update:

- someone else's incomes still cannot be changed there; their personal lines and expenses can;
- the form of someone else's line previews "what's left" as if the line were mine. What is saved is right;
- it shows the private switch on someone else's line; turning it on is refused;
- the history says "son revenu" when one person changed another's;
- quick add still never offers someone else's line.

