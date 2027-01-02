# Feature Specification: Edit Incomes and Expenses for Everyone

**Feature Branch**: `008-edit-for-everyone`

**Created**: 2027-01-02

**Status**: Draft

**Input**: User description: "An editor should be able to set the incomes and expenses for everyone"

## Clarifications

### Session 2027-01-02

- Q: Who is an editor, since the budget has no such role? → A: Everyone who can already edit the budget: Owner, Admin and Member. No new role; only Viewers cannot.

## Context

Often one person of a household prepares the month for both. Today they cannot finish it: each person's incomes, and the expenses on their personal lines, can only be changed by that person, whatever the role of the one preparing. The plan waits until everyone has signed in and typed their own figures.

| | Today | With this feature |
|---|---|---|
| Another person's incomes | read only | an editor adds, changes, deletes and confirms them |
| Another person's personal lines, not private | read only | an editor adds, changes and deletes them |
| Transactions and recurring expenses on those lines | read only | an editor records, changes and deletes them |
| Another person's private lines | hidden, one "Private" amount | unchanged |
| Shared lines and transactions | every role but Viewer | unchanged |

In this document, an **editor** is the Owner, an Admin or a Member of the budget: everyone but Viewers.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Set everyone's incomes (Priority: P1)

Fabien prepares December. He types Maëlle's salary and meal vouchers next to his own, and the plan immediately shows what each of them has left.

**Why this priority**: Incomes drive every other figure: proportional splits, what is left, transfers. One missing income makes the whole plan wrong.

**Independent Test**: As an editor, enter all the incomes of a new month for two people, then sign in as the other person and see the same incomes and totals.

**Acceptance Scenarios**:

1. **Given** a draft month without Maëlle's income, **When** Fabien, an editor, adds "Salaire" of 2 000,00 € for Maëlle, **Then** it is listed under Maëlle, counts in Maëlle's figures, and proportional lines are divided again.
2. **Given** Maëlle's income carried over and waiting for confirmation, **When** Fabien confirms it or changes its amount, **Then** the month no longer waits for Maëlle.
3. **Given** Maëlle has an income, **When** Fabien deletes it, **Then** he is asked to confirm, with Maëlle's name shown, before it disappears.
4. **Given** Fabien changed Maëlle's salary, **When** Maëlle opens the month, **Then** they see the new amount, can change it back, and the history says that Fabien changed it, from which amount to which.
5. **Given** a Viewer, **When** they open the incomes, **Then** everyone's incomes are readable without any control to change them.

---

### User Story 2 - Plan everyone's personal expenses (Priority: P2)

Fabien adds Maëlle's phone plan and corrects the amount of Maëlle's gym in the month's plan.

**Why this priority**: With the incomes, this completes the plan for one person working alone.

**Independent Test**: As an editor, add, change and delete a personal line of another person, and check that person's totals.

**Acceptance Scenarios**:

1. **Given** an open month, **When** an editor adds a personal line, **Then** they choose whose it is, themselves by default, and only that person's figures change.
2. **Given** Maëlle's recurring personal line, **When** an editor changes its amount, **Then** they choose between this month only and from this month on, as for their own lines.
3. **Given** Maëlle has private lines, **When** an editor opens the plan, **Then** they still see one "Private" amount for Maëlle and cannot open, change or delete what is in it.
4. **Given** an editor is changing another person's line, **When** they look for the "private" setting, **Then** it is not offered: only the person concerned can make their line private.

---

### User Story 3 - Record everyone's spending (Priority: P3)

Fabien goes through the receipts and records Maëlle's gym payment on Maëlle's line, paid by Maëlle.

**Why this priority**: The plan is useful without it, but planned and actual only compare when somebody records the spending.

**Independent Test**: As an editor, record, change and delete a transaction on another person's personal line, and check the line's actual amount.

**Acceptance Scenarios**:

1. **Given** a new transaction, **When** an editor chooses its line, **Then** other people's personal lines that are not private are offered with their owner's name, after the editor's usual lines.
2. **Given** an editor picks a personal line of Maëlle, **When** they have not chosen who paid, **Then** Maëlle is proposed as the payer.
3. **Given** a transaction on Maëlle's personal line, **When** an editor changes or deletes it, **Then** the line's actual amount follows and the history names the editor.
4. **Given** the editor records an expense of their own, **When** they open "+", **Then** nothing takes longer than before: no extra step or question.

---

### Edge Cases

- **Both change the same income or line at the same time**: the second person sees the newer value and chooses, as for shared lines. Nothing is overwritten silently.
- **The line becomes private while an editor has it open**: saving is refused with an explanation, and the line's details leave the editor's screen.
- **The editor becomes a Viewer, or is removed, while typing**: saving is refused, nothing changes, and the controls disappear.
- **Closed month**: nobody changes it, editor or not, until it is reopened.
- **The person has left the budget**: their past figures stay as they are and can no longer be changed by this feature.
- **Viewers**: they have no incomes or personal lines, so they are not in the list of people to choose from.
- **An expense recorded offline by an editor on a line that has since become private**: it is kept among the changes to resolve, with the reason, never lost.

## Requirements *(mandatory)*

### Functional Requirements

**Who**

- **FR-001**: The system MUST allow editors to change the incomes and expenses of every contributing person of the budget. An editor is anyone whose role is Owner, Admin or Member. No role is added and nothing has to be turned on.
- **FR-002**: The right MUST apply in every direction: a Member may change the Owner's figures as the Owner may change theirs.
- **FR-003**: The right MUST be checked each time a change is saved, not only by hiding controls. A refused change MUST alter nothing.
- **FR-004**: Viewers MUST remain read-only.

**Incomes**

- **FR-005**: Editors MUST be able to add, change, delete and confirm the incomes of any contributing person, with the same fields as their own: label, amount, "counts toward the household budget" and "meal voucher".
- **FR-006**: An income changed by an editor MUST have the same effects as if its owner had changed it, including dividing proportional lines again.

**Planned expenses**

- **FR-007**: Editors MUST be able to add, change, reorder and delete the personal lines of any contributing person, except private ones.
- **FR-008**: When adding an income or a personal line, editors MUST see and be able to choose whose it is. The choice MUST be the editor by default, or the person whose section they started from.
- **FR-009**: An existing income or line MUST NOT move from one person to another.

**Recorded expenses**

- **FR-010**: Editors MUST be able to record, change and delete transactions and recurring expenses on any person's personal lines, except private ones.
- **FR-011**: When an editor picks another person's personal line, that person MUST be proposed as the payer, and the editor MUST be able to choose another.
- **FR-012**: Recording one's own expense MUST NOT gain any step, and MUST still take under 10 seconds.

**Privacy and trust**

- **FR-013**: Private lines, their transactions and their history MUST stay hidden from editors and unchangeable by them, exactly as today.
- **FR-014**: Only the person concerned MUST be able to make their line private or to make it visible again.
- **FR-015**: Wherever an editor changes something that belongs to someone else, that person's name MUST be visible before saving.
- **FR-016**: Every change MUST be recorded with who made it, whose item it was, when, and the old and new values, and appear in the month's history to everyone who may see the item.
- **FR-017**: The person concerned MUST be able to change or undo by hand anything an editor did to their items.
- **FR-018**: Changes MUST appear on the other people's screens within 5 seconds when they are online, and two people changing the same item MUST never overwrite each other silently.

### Key Entities

- **Editor**: the Owner, an Admin or a Member of the budget (FR-001).
- **Income**: belongs to one person for one month. New: may be entered by someone else, without changing whose it is.
- **Personal line**: a planned expense of one person, possibly private. New: if not private, may be managed by an editor.
- **Transaction**: a recorded expense; on a personal line, it follows that line's rule.
- **Change record**: who did what. New: also names the person concerned when it is not the author.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: One editor alone prepares a complete month for two people, with every income and personal expense that is not private, in under 10 minutes and without the other person signing in.
- **SC-002**: In 100% of attempts, a Viewer, or someone outside the budget, is refused any change to anyone's incomes or expenses.
- **SC-003**: No label, amount or detail of a private line reaches an editor, on any screen, export or message.
- **SC-004**: 100% of changes made for someone else show their author in the history.
- **SC-005**: The median time to record one's own expense stays under 10 seconds.
- **SC-006**: At least 4 of 5 participants correctly say whose income they are changing before they save.

## Assumptions

- "Expenses" means both planned lines and recorded transactions, including recurring ones.
- "Everyone" means the people of the budget who contribute: Owner, Admins and Members. Adding people without an account is out of scope.
- Private lines stay private: it is the promise made when a line is marked private, and privacy comes before convenience in the constitution.
- The people of a budget trust each other with their figures that are not private; nobody can opt out, except by marking a line private. Incomes cannot be private, as today.
- No notification or approval is needed: the history and the updated figures tell the person concerned.
- Linking someone's savings line to a goal, marking someone's transfer as done and personal settings stay with the person concerned.
- The feature is built in the web app. The phone app, being retired, gets no new screens but keeps working.
- This replaces spec 003 FR-010 ("editable only by the member they belong to") and the matching part of spec 004 FR-009 and FR-018.
