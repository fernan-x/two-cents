# Research: Edit Incomes and Expenses for Everyone

Findings come from reading the code on 2027-01-02. No open question remains.

## R1. One rule

- **Decision**: `canEditItem(role, me, { ownerId, isPrivate }, activeMemberIds)` in `packages/shared/src/domain/permissions.ts`. True when the role may write (`entries.write`) and the item is shared, mine, or belongs to a current member and is not private. Month status stays a separate check.
- **Rationale**: About ten places compare the owner with the caller today. One function cannot drift.
- **Alternatives**: removing the checks (would open private lines); a new permission or role (rejected in the spec).

## R2. Whose income

- **Decision**: optional `membershipId` when adding and confirming incomes; absent means the caller. Updates and deletions use the income's id. The permission name `income.write.own` stays, since its roles are already the right ones; its comment is corrected.
- **Rationale**: older apps send nothing and keep their behaviour. `PUT …/members/me/income/:monthStart` is unchanged.
- **Alternatives**: an address per person (duplicates the routes).

## R3. Person who left

- **Decision**: a person must contribute to the month and still be in the budget. Otherwise their items are not editable and nothing can be added for them (`NOT_LINE_OWNER`, `NOT_INCOME_OWNER`).
- **Rationale**: spec edge case. An open past month can still list a former member.

## R4. Private lines

- **Opening or changing**: another person's private line stays `NOT_FOUND`, including just after it became private. The web form then closes and reloads the month.
- **Setting private**: `isPrivate: true` on a line that is or becomes someone else's is refused with `NOT_LINE_OWNER`. Omitted or `false` is accepted, as the line is already visible.
- **Reordering**: the request lists the visible lines only. They are put back in the places visible lines held; hidden ones keep their position. A `STALE_STATE` answer lists visible ids only. Today the comparison includes hidden lines, which would always fail and would reveal them.
- **"From this month on"**: later months where the line is now private to someone else are skipped. Today they would be changed.
- **Offline**: an expense on a line that became private is refused with `NOT_LINE_OWNER` and already waits in "À résoudre". Only its message changes.

## R5. Existing leak: recurring expenses on private lines

- **Finding**: `GET …/recurring-transactions` returns every rule with its label, amount and line name, whoever owns the line. Any editor can change or delete it. Its history entries are never marked private. The personal data export lists every rule too. This breaks spec 004 FR-048 today.
- **Decision**: rules whose series is someone else's private line are left out of the list and answer `NOT_FOUND`; their history is marked private, and the export leaves them out. Privacy is read from the most recent month of the series. A data-only migration marks past entries whose series is private in its latest month.
- **Rationale**: this feature promises that private lines stay hidden (FR-013, SC-003). Leaving rules out, rather than showing "Privé", needs no new shape for old apps.
- **Alternatives**: hiding only the line's name (the rule's own label usually says the same).

- **Second leak, found while building**: moving a private expense to another month, or off its private line, wrote a history entry that was not private. An entry is now private when the expense was private before or after the change. Receipts follow the same rule as their expense.

## R6. Recording quickly

- **Decision**: the first chips and the automatic suggestion stay limited to shared lines and my own. Other people's lines appear only under "all lines", after mine, as "Sport · Maëlle". Picking one proposes its owner as payer until a payer is chosen by hand; going back to my line or a shared one proposes me again.
- **Rationale**: labels are learned from everyone's expenses. Typing "Sport" could otherwise silently choose Maëlle's line for my own expense.
- **Alternatives**: a person selector first (adds a step, against FR-012).

## R7. History

- **Decision**: `ChangeView` gains `owner`, the person concerned, null for shared items, hidden entries and older ones without it. Transactions and recurring expenses start storing the owner of their personal line. The web names the person only when they are not the author.
- **Rationale**: `month_change.owner_membership_id` already exists and is filled for lines and incomes.

## R8. What stays own-only

Goal links, transfer marks and personal settings. `goals.ts` keeps its own check and is not moved to the shared rule.
