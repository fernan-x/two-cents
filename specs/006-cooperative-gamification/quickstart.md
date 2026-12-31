# Quickstart: Cooperative Gamification (releases 1 and 2)

Contracts: [contracts/rest-api.md](contracts/rest-api.md). Data: [data-model.md](data-model.md).

## Prerequisites

- Features 001–005 running locally ([005 quickstart](../005-monthly-dashboard/quickstart.md)); migrations `0009_habits.sql` and `0010_mascot_goals.sql` applied
- **Maëlle**, **Fabien** and a Viewer in one budget, on two devices; a physical device for push
- Release 2 adds native code (app icon): make a new development build. In an older one everything works except that switch, which is hidden

## Automated checks

```bash
pnpm --filter @two-cents/shared build && pnpm --filter @two-cents/shared test
pnpm --filter two-cents-backend test
pnpm --filter two-cents-backend test:e2e
pnpm --filter two-cents-mobile test
pnpm lint && pnpm typecheck
```

## Manual scenarios

| # | Story | Steps | Expected |
|---|---|---|---|
| 1 | US1 | Record Monday, confirm Tuesday, nothing Wednesday, record Thursday | 3 days on both devices; pass used Wednesday |
| 2 | US1 | Record offline, sync two days later | The day of recording counts |
| 3 | US1 | Delete a past day's only transaction | That day is offered as "nothing spent" |
| 4 | US2 | Review a month, raise one amount, confirm | Month closed, next month created with the new amount, badge once |
| 5 | US2 | Leave the review halfway, reopen the app | Nothing changed; choices are still there |
| 6 | US2 | Fabien edits the plan during Maëlle's review | She is told that figures changed; nothing is applied |
| 7 | US2 | Maëlle has a private envelope | It appears only as "Private" |
| 8 | US4 | Fabien turns everything off, then records | He sees nothing; Maëlle's streak still grows |
| 9 | US4 | Maëlle turns nudges on, nobody records | One push at her hour; none if Fabien records first |
| 10 | Accessibility | Screen reader, largest text, dark mode | Every state is readable, every action reachable |
| 11 | US3 | Name the dog on one phone, pick a collar | Same dog on the other phone |
| 12 | US3 | Swipe across the dog, then scroll the page starting on it | The swipe confirms "nothing spent"; the page still scrolls |
| 13 | US3 | Three full days without an entry, then tap the dog | Asleep, then quick add opens |
| 14 | US3 | Put a shared envelope over plan, then only a private one | Puppy eyes, then no reaction |
| 15 | US3 | Turn on "As the app icon" (new build) | The icon changes on this phone only |
| 16 | US5 | Goal of 1 000 €, linked line, record 250 € | Jar at 25 %; one celebration per member, 3 seconds at most |
| 17 | US5 | Delete the linked line | Told first that its part leaves the jar |
| 18 | Accessibility | Reduce motion on | The dog never moves; every mood is still in words |
