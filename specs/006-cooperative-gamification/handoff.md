# Handoff: Cooperative Gamification

**Written**: 2026-12-31, on branch `006-cooperative-gamification`. For whoever continues this feature.

## Where things stand

- **Releases 1 and 2 are built**: T001–T025 and T027–T036 in [tasks.md](./tasks.md).
- Release 1 is committed and pushed. **Release 2 is not committed yet**, unless git says otherwise.
- **Never run on a phone or simulator.** T026 and scenarios 11–18 of [quickstart.md](./quickstart.md) are still to do.
- No pull request was opened.

## Artwork

Received on 2026-12-31, for releases 2 and 3. The five poses and the icon are in `mobile/assets/mascot/`. After replacing a drawing, run `node scripts/build-mascot.js` in `mobile/`.

The snow scene for release 3 is **not** in the repository: it is `snow-scene.svg` in `samoyed-app-art.zip`, in the user's `~/Downloads/samoyede/`.

## Next

1. The user tries releases 1 and 2 on their phones, with a new development build.
2. Release 3 (T037–T043), when they ask for it. Bandana, winter coat and hat are already in the pose files: take them out of `NOT_YET` in `scripts/build-mascot.js`.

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
