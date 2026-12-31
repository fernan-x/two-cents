# Handoff: Cooperative Gamification

**Written**: 2026-12-31, on branch `006-cooperative-gamification`. For whoever continues this feature.

## Where things stand

- **Release 1 is built** (US1 streak, US2 monthly review, US4 settings and nudges): T001–T025 in [tasks.md](./tasks.md).
- Last full run: 1,031 tests passing (shared 376, backend unit 90, backend e2e 368, mobile 197), lint and typecheck clean.
- **Never run on a phone or simulator.** T026 (manual scenarios of [quickstart.md](./quickstart.md)) is still to do.
- No pull request was opened.

## Waiting on the user

The user is providing the Samoyed artwork themselves and said to **wait for them**. Release 2 was not started for that reason. What was suggested to them:

- Five poses, for the moods of FR-019: calm, smile, puppy eyes (curious, never sad), asleep on a sofa, zoomies.
- SVG on a transparent background, the same canvas and scale for every pose, readable at about 120 px wide, with a soft outline or shading so a white dog shows on a white card.
- Separate named layers: tail, body, coat, collar, head, ears, eyes, mouth.
- The coat in 5 sizes (FR-020), and the collar in one flat colour the app can change.
- Optional: an app icon, 1024 × 1024, on a solid colour.
- For release 3 only: bandana, winter coat, Christmas hat and a snow background.

The suggested folder is `mobile/assets/mascot/`. They may send the smile pose first: check its layers, size and contrast in light and dark mode before they draw the rest.

## Next, once the artwork arrives

1. T027: check whether Expo SDK 58 supports alternative app icons (research R9, not checked yet).
2. T028–T036, release 2. T037–T043 are release 3.

SC-001 and SC-002 cannot be measured before T042.

## Worth knowing

- Rewards are computed on every read, never stored (R1). Do not add counters.
- The day of a check-in comes from the time inside the transaction's UUID v7 (R2), not from `created_at`.
- `nothing_spent_day` and `month_review` hold no member id on purpose (FR-001).
- The review calls the spec 003 use cases inside one transaction (R5). It sends the dashboard tag from when the review **started**, because the dashboard refreshes every 2 s.
- The migration `0009_habits.sql` ends with a hand-added `UPDATE`: generating the file again drops it.
- After changing `packages/shared`, run `pnpm --filter @two-cents/shared build`: the other packages read `dist`.
- The mobile offline queue also carries "nothing spent" (`['tracking', 'nothingSpent']`). Never change `BUSTER` in `persist.ts`: it would discard unsent transactions.
- `.specify/feature.json` is ignored by git. On another machine, set it to `{"feature_directory": "specs/006-cooperative-gamification"}`.
