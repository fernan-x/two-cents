# Quickstart: Monthly Dashboard

Validation guide for feature 005. Contracts: [contracts/rest-api.md](contracts/rest-api.md). Data: [data-model.md](data-model.md). Decisions: [research.md](research.md).

## Prerequisites

- Features 001–004 running locally ([004 quickstart](../004-transaction-tracking/quickstart.md)); migration `0008_dashboard.sql` applied.
- New development builds: `react-native-view-shot` and `expo-print` contain native code.
- One budget with **Maëlle** (owner), **Fabien** (member) and a Viewer, on two devices.
- **Novembre 2026** from the 003 example, Active, plus a private personal line for Maëlle.
- A physical device for push; simulators receive none.

## Automated checks

```bash
pnpm --filter @two-cents/shared test        # dashboard/ incl. property tests (SC-003, SC-004)
pnpm --filter two-cents-backend test
pnpm --filter two-cents-backend test:e2e    # authz, privacy leak, cache tag, transfer, recap once
pnpm --filter two-cents-mobile test
pnpm --filter two-cents-mobile typecheck && pnpm --filter two-cents-mobile lint
```

Expected: all green, with at least 1 000 generated months.

## Manual scenarios

| # | Story | Steps | Expected |
|---|---|---|---|
| 1 | US1 | Record 50,00 € unassigned, reopen the app on 12 November | No tap needed: income 4 990,00 €, planned 4 838,68 €, spent 50,00 €, projected 101,32 €; Maëlle −6,84 € with icon and text; Fabien 158,16 €; 18 days left |
| 2 | US1 | Switch to Maëlle | Her figures; view named in text |
| 3 | US1 | Fabien records an expense while Maëlle watches | Updates within 5 s |
| 4 | US1 | Airplane mode, kill the app, reopen | Still signed in; last figures and their time |
| 5 | US1 | Record offline, install a build with a higher version, reopen | The transaction is still waiting, then syncs once |
| 6 | US2 | Device and server on 1 December, no Décembre; tap "Create from Novembre" on both devices | One Draft month; both see it |
| 7 | US2 | Month created only by entering an income | Income shown, invitation still offered |
| 8 | US3 | Negative plan, one envelope at 105%, one at 85%, an open balance | 3 alerts in order, "1 more"; each opens its subject |
| 9 | US3 | "Loyer" recorded 5 October, nothing by 8 then 9 November | No alert on the 8th; alert on the 9th without any edit |
| 10 | US4 | Maëlle ticks 1 862,52 €, then her share rises by 10 € | Done on both devices, then "10,00 € more to transfer" |
| 11 | US4 | Fabien raises her share while she is about to tick | Told that the amount changed; nothing ticked |
| 12 | US5 | Tap every amount | Each total equals the figure |
| 13 | US6 | 1 000 € spent, 150 € unplanned | 15%, up to 3 items |
| 14 | US7 | Open a Closed month | Final figures, no days left, one tap back |
| 15 | US7 | Restaurants 200 € then 280 € in closed months | "Restaurants +40%" with amounts |
| 16 | US8 | As Maëlle, share as image and PDF | Same figures; only "Private" for her private line; "provisional" while not Closed |
| 17 | US9 | Recap on for Maëlle only; close, reopen, close | One push, to Maëlle, no amount; opens Novembre with the amount saved and envelopes within budget |
| 18 | Privacy | As Fabien, inspect dashboard and trends responses | No label, category or id of Maëlle's private line; same projected total as hers |
| 19 | Viewer | Open the dashboard | Read only; no creation, no transfer tick |
| 20 | Accessibility | Screen reader, largest text, dark mode, grayscale | Every state and chart value can be stated |

## Measuring

- **SC-001**: release build on a mid-range Android phone, 20 cold starts with saved data. Time from launch to headline numbers: under 1 s in at least 19.
- **SC-002**: 10 participants, 5 seconds, both "what's left" amounts: at least 9 correct.
- **SC-007**: repeat the 004 recording test from the dashboard: median under 10 s.
- **Server**: dashboard p95 < 300 ms with 80 lines, 300 transactions, 6 members; `304` < 50 ms.
