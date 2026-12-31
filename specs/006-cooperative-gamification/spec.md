# Feature Specification: Cooperative Gamification

**Feature Branch**: `006-cooperative-gamification`

**Created**: 2026-12-31

**Status**: Draft

**Input**: User description: "Make the two habits that actually make a budget work feel rewarding: (1) recording spending as it happens and (2) the monthly review together. Cooperative, never competitive: partners play on the same team, and nothing shames anyone. Ideas: a household mascot, a fluffy white Samoyed modelled on the household's own dog (customisable name, optional details such as collar colour), an original illustration in a few poses: big smile when on track and spending is logged, puppy eyes when an envelope goes over budget, asleep on the sofa when nobody has logged for a few days (tap to wake and open quick add), zoomies when a month closes within budget, a goal milestone is hit or the streak sets a record; fluff grows with the streak; brushing the dog is the daily 'nothing spent today' check-in; unlockable cosmetics; also in empty states, an app icon variant and notifications ('🐾 Ta dose de câlins : 2 transactions à noter aujourd'hui'). Shared logging streak with one free pass per week. Monthly closing ritual: 5-minute guided review on one phone, awarding the month's badge. Envelope wins: a bone per envelope within budget, leftovers swept into a savings goal. Savings goals as jars with milestones at 25/50/75/100%. Opt-in cooperative challenges showing progress and money saved. Badges. Year in review in January. Rules: everything can be turned off per member; max 1 nudge per day, none at night; never compare members, never show a 'loser', never use guilt, over-budget messages are neutral and suggest an action; rewards are cosmetic, never financial advice; points and streaks impossible to inflate by creating and deleting fake transactions. Success: ≥ 70% of active days include at least one logged transaction after the first month; ≥ 80% of months are closed with the review ritual."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Keep a shared logging streak (Priority: P1)

Each day, someone in the household records a transaction, or confirms "nothing spent today". The household sees one shared streak grow. A forgotten day is covered by the week's free pass.

**Why this priority**: Recording spending as it happens is the first of the two habits. Everything else in the budget depends on it, and the streak has value even without a mascot.

**Independent Test**: Record on Monday, confirm "nothing spent" on Tuesday, do nothing on Wednesday, record on Thursday. Check that the streak reads 3 days on Thursday with the week's free pass used on Wednesday, and is identical for both members.

**Acceptance Scenarios**:

1. **Given** a streak of 4 days, **When** either member records today's first transaction, **Then** the streak becomes 5 for the whole household, without naming who recorded it.
2. **Given** nothing was recorded today, **When** a member confirms "nothing spent today", **Then** today counts in the streak.
3. **Given** the free pass is unused this week, **When** a day ends with no check-in, **Then** the pass covers it automatically, and the streak is kept but does not grow.
4. **Given** the pass was already used this week, **When** another day ends with no check-in, **Then** the streak ends, the best streak is kept, and the message is an invitation ("A new streak starts with your next entry").
5. **Given** a transaction was the only check-in of a day, **When** it is deleted, **Then** that day no longer counts unless a member confirms it as "nothing spent".
6. **Given** a transaction recorded offline on Tuesday, **When** it syncs on Thursday, **Then** Tuesday counts as checked in.

---

### User Story 2 - Close the month together (Priority: P1)

At the end of the month, the couple sits down with one phone. A guided review takes them through what went well, what drifted, and what to adjust next month, then closes the month and awards its badge.

**Why this priority**: The monthly review is the second habit. It works without any other story in this feature.

**Independent Test**: On an Active month with one envelope over budget and two within, complete the review and raise one amount for next month. Check that the month is Closed, the next month holds the new amount, the badge is awarded once, and it took under 5 minutes.

**Acceptance Scenarios**:

1. **Given** an Active month within 3 days of its end or already ended, **When** a member with edit rights opens the dashboard, **Then** they are invited to start the review.
2. **Given** a review in progress, **Then** it shows in order: what went well, what drifted, leftovers (when goals exist), adjustments for next month, and a confirmation listing everything that will change.
3. **Given** "Courses" went 20,00 € over, **When** the "what drifted" step is shown, **Then** it reads neutrally ("Courses: 20,00 € over plan") and suggests an action such as adjusting next month's amount.
4. **Given** the couple confirms, **Then** adjustments and leftovers are applied, the month is closed and its badge is awarded, all together or not at all.
5. **Given** the review is left before confirming, **Then** nothing has changed, and it can be resumed.
6. **Given** the signed-in member has private lines, **When** the review is shown, **Then** those lines appear only as a "Private" amount, because the partner is looking at the same screen.
7. **Given** a month closed without the review, **Then** it closes normally, with no badge and no reproach.

---

### User Story 3 - Meet the household's Samoyed (Priority: P2)

The household names its Samoyed. On the dashboard, its pose tells them at a glance how the month feels. When it sleeps on the sofa, a tap wakes it and opens quick add; brushing it confirms "nothing spent today".

**Why this priority**: The mascot gives both habits their warmth, but they work without it.

**Independent Test**: Name the dog, then reproduce each condition of FR-019 and check the matching pose, text label and tap result. Brush it on a day without transactions and check that the day is checked in.

**Acceptance Scenarios**:

1. **Given** the month is on track and someone checked in today or yesterday, **Then** the dog smiles and wags its tail.
2. **Given** an envelope is over budget, **Then** the dog shows puppy eyes with "Let's look at this together", and tapping it opens that envelope.
3. **Given** 3 full days without a check-in, **Then** it sleeps on the sofa, and tapping it wakes it and opens quick add.
4. **Given** nothing was recorded today, **When** a member brushes the dog, or uses the equivalent button, **Then** today is confirmed as "nothing spent".
5. **Given** the month closes within budget, a goal milestone is reached or the streak sets a new record, **When** a member next opens the app, **Then** they see the zoomies once.
6. **Given** a longer streak, **Then** the dog's coat is fluffier.
7. **Given** a member renames the dog or changes its collar, **Then** everyone in the budget sees the change.

---

### User Story 4 - Choose what I want to see and hear (Priority: P2)

A member who dislikes games turns off some or all of it, for themselves only. A member who wants a reminder allows one gentle nudge a day.

**Why this priority**: A playful layer that cannot be silenced would drive one partner away from the budget.

**Independent Test**: Turn everything off as Fabien and check that no element of this feature shows for him, that all budget features still work, and that Maëlle's view and the streak are unchanged. Turn nudges on as Maëlle and check that she gets at most one per day, never at night.

**Acceptance Scenarios**:

1. **Given** a member turns everything off, **Then** they see no mascot, streak, bones, badges, challenges or year in review, and receive no nudge.
2. **Given** that member records a transaction, **Then** it still counts for the household streak.
3. **Given** nudges are on and nobody checked in today, **When** the member's chosen time comes, **Then** they receive one nudge at most.
4. **Given** someone already checked in today, **Then** no check-in nudge is sent.
5. **Given** two reasons to nudge on the same day, **Then** only the more important is sent.

---

### User Story 5 - Fill savings jars together (Priority: P2)

The household creates a shared goal such as "Vacances, 2 000 €" and watches its jar fill as savings are recorded. Reaching 25, 50, 75 and 100% is celebrated.

**Why this priority**: Goals give the effort a purpose, and leftovers need somewhere to go. The app has none today.

**Independent Test**: Create a 1 000,00 € goal, link a savings line and record 250,00 € on it. Check that the jar shows 25% and the milestone is celebrated once for each member.

**Acceptance Scenarios**:

1. **Given** a goal linked to a shared savings line, **When** a transaction is recorded on that line, **Then** the jar rises by exactly that amount.
2. **Given** a jar at 24%, **When** a contribution brings it to 52%, **Then** one celebration is shown, for the 50% milestone.
3. **Given** money is taken back out, **Then** the jar goes down without reproach, and a milestone reached again is not celebrated twice.
4. **Given** a goal reaches 100%, **Then** it is celebrated and can be archived, keeping its history.
5. **Given** any goal, **Then** it shows the household's total and never each member's part.

---

### User Story 6 - Earn bones and sweep leftovers (Priority: P3)

When the month closes, each envelope that stayed within budget earns the dog a bone. During the review, the couple can sweep what is left in envelopes into a goal's jar.

**Why this priority**: It rewards the outcome of the review, and depends on stories 2 and 5.

**Independent Test**: Close a month with 3 shared envelopes, two within budget with 12,00 € and 18,00 € left, and a month left over of 25,00 €. Check that 2 bones are earned, that at most 25,00 € can be swept, and that the jar and the month's savings both rise by the swept amount.

**Acceptance Scenarios**:

1. **Given** an envelope with spending recorded and spent ≤ planned, **When** the month closes, **Then** it earns one bone.
2. **Given** an envelope went over budget, **Then** it earns no bone, and no "missed" bone is shown.
3. **Given** leftovers of 30,00 € but a month left over of 25,00 €, **When** the couple sweeps, **Then** at most 25,00 € can be swept, and the app explains why.
4. **Given** a sweep is confirmed, **Then** it is recorded as a savings transaction in the closing month, and the couple is reminded to make the transfer at their bank.
5. **Given** a month is reopened and an envelope then goes over, **When** it is closed again, **Then** its bone is no longer counted.

---

### User Story 7 - Earn badges and dress the dog (Priority: P3)

The household collects badges for shared achievements. Badges and bones unlock collars, bandanas, a winter coat or a snow background.

**Why this priority**: Long-term motivation, useful only once the habits exist.

**Independent Test**: Reach each condition of FR-037 with test data and check that each badge is awarded once to the household. Unlock an item, put it on, and check that the partner sees it.

**Acceptance Scenarios**:

1. **Given** a 30-day streak is reached, **Then** the household receives the badge, dated, with no member named.
2. **Given** a locked badge or item, **Then** what unlocks it is stated, with current progress.
3. **Given** the badge "100 transactions" at 99, **When** a member creates and deletes a transaction repeatedly, **Then** the count stays at 99.
4. **Given** it is December, **Then** the Christmas hat is available to every household, and it is put away in January.

---

### User Story 8 - Take on a challenge together (Priority: P3)

The household picks a short challenge such as "No food delivery this week" and follows its progress and the money saved.

**Why this priority**: Fun and useful, but optional by nature.

**Independent Test**: Start each of the three challenge types, record matching transactions and check progress, result and money saved against a manual calculation.

**Acceptance Scenarios**:

1. **Given** no challenge was chosen, **Then** none runs; challenges are only suggested in their own section.
2. **Given** "No food delivery this week" on a chosen category, **When** the week ends with no spending on it, **Then** the challenge is completed and shows the money saved compared with the usual week.
3. **Given** "Cook at home 5 evenings", **When** any member ticks an evening, **Then** the shared count goes up by one, at most once per evening.
4. **Given** a challenge ends without being met, **Then** it shows what was done ("3 evenings cooked at home") and offers to try again, without the word "failed".

---

### User Story 9 - Look back on the year (Priority: P3)

In January, the household opens a recap of its year and can share it.

**Why this priority**: Happens once a year and needs months of data.

**Independent Test**: With 12 closed months, open the recap in January and check each figure against the closed months; share it and check that it contains no private label and no comparison between members.

**Acceptance Scenarios**:

1. **Given** at least 3 closed months last year, **When** January starts, **Then** the recap shows total saved, best month, envelope champion, longest streak and badges earned.
2. **Given** December is not closed yet, **Then** the recap says that it is provisional and invites the household to close December.
3. **Given** fewer than 3 closed months, **Then** no recap is offered.
4. **Given** the member shares it, **Then** they see a preview first, and nothing leaves the device before they confirm.

---

### Edge Cases

- **Today is not over**: The current day never breaks a streak. It reads "not yet checked in".
- **Members in different time zones**: Days follow the budget's time zone, so everyone sees the same streak.
- **Backdated transaction**: Recording today an expense dated last Tuesday checks in today, not last Tuesday.
- **Automatic recurring transactions**: They never check in a day, since nobody acted.
- **CSV import**: It checks in the day of the import only, whatever the dates of its rows.
- **"Nothing spent" then a purchase**: Recording a transaction later that day replaces the confirmation; the day counts once.
- **Both members brush offline**: The day counts once.
- **Very late sync**: An entry made offline more than 7 days before syncing counts on the day it syncs.
- **Holiday longer than the free pass**: The streak ends and restarts; the best streak is kept.
- **Several mascot moods apply**: The order of FR-019 decides. The dashboard's alerts (spec 005) still show everything.
- **No month or no plan yet**: The dog is calm and introduces the next step.
- **Only private envelopes over budget**: The mascot does not react, since its mood would reveal a private line to the partner.
- **Partner starts the review at the same time**: The second confirmation is refused, with a message that the month was just closed.
- **Data changes during the review**: The confirmation shows the latest figures, and asks again if they changed.
- **Month closed late**: The review stays available for any ended Active month, and the badge is the same.
- **Next month does not exist**: The review creates it from the current month (spec 003 FR-005) as part of the confirmation.
- **Month with no envelope or no transaction**: The review skips steps that have nothing to show.
- **Linked savings line deleted**: Its past contributions leave the jar, as its transactions become unassigned (spec 004 FR-045); the member is told before confirming.
- **Goal target changed**: The percentage is recomputed; milestones already celebrated are not celebrated again.
- **Several celebrations at once**: They are combined into one.
- **Solo household**: Everything works for one member; wording does not assume a couple.
- **Member who left**: The streak, badges and bones stay with the household.
- **Viewer**: Sees the household's mascot, streak and badges, but cannot check in, brush, choose or change anything.
- **Reduced motion or screen reader**: Animations become still poses, and each pose has a text description.

## Requirements *(mandatory)*

### Functional Requirements

**Principles for the whole feature**

- **FR-001**: The streak, bones, badges, goals and challenges MUST belong to the household. No screen, message, notification or shared recap of this feature MUST show, rank or compare what each member did.
- **FR-002**: Texts MUST NOT use blame, failure or loss wording. Every over-budget message MUST state the fact neutrally and offer an action. All texts MUST be reviewed against this rule before release.
- **FR-003**: Rewards MUST be cosmetic only. They MUST NOT unlock budget features, have monetary value, be sold, or give financial advice.
- **FR-004**: The streak, bones, badges, counts and unlocked items MUST always follow from records that currently exist. When a deletion, edit or reopened month means a condition is no longer met, the reward MUST be withdrawn without a message, and MUST return without a second celebration if met again. Creating then deleting a transaction MUST leave every one of them as if it had never existed, except for a day explicitly confirmed under FR-010.
- **FR-005**: No element of this feature MUST delay or cover quick add (spec 004 SC-001) or the dashboard's headline numbers. Celebrations MUST appear after saving, last at most 3 seconds and be dismissible with a tap.

**Logging streak**

- **FR-006**: A day MUST count as checked in when at least one member recorded a transaction on that day (quick add, "paid as planned" or CSV import) or confirmed "nothing spent today". Transactions created automatically and edits MUST NOT count.
- **FR-007**: The day MUST be that of the recording, not the transaction's date, in the budget's time zone. Entries made offline MUST count on the day they were made if synced within 7 days, and otherwise on the day of the sync.
- **FR-008**: The streak MUST equal the number of checked-in days in an unbroken run, up to today. One missed day per calendar week (Monday to Sunday) MUST be covered automatically by the free pass, which keeps the streak without adding to it. Unused passes MUST NOT accumulate.
- **FR-009**: "Nothing spent today" MUST be offered to Owners, Admins and Members only while the current day has no check-in, MUST apply to the current day only (except FR-010), and MUST work offline.
- **FR-010**: When deleting a transaction removes a past day's only check-in, the member MUST be offered to confirm that day as "nothing spent".
- **FR-011**: The current streak, best streak and state of this week's pass MUST be visible from the dashboard.

**Monthly review**

- **FR-012**: The review MUST be available to Owners, Admins and Members for any Active month, from 3 days before its end, and MUST be proposed on the dashboard until the month is closed. Closing without it (spec 003 FR-003) MUST remain possible.
- **FR-013**: The review MUST present: (1) what went well: envelopes within budget, savings, streak; (2) what drifted: up to 5 largest overruns and unplanned items; (3) leftovers to sweep, when FR-033 allows; (4) adjustments for next month; (5) a confirmation of everything that will change.
- **FR-014**: Adjustments MUST follow spec 003's edit rights and rules, including "from this month on" or "this month only". If next month does not exist, it MUST be created from the current month.
- **FR-015**: Confirming MUST apply adjustments, sweeps and closing together or not at all. Before that, nothing MUST change. It requires a connection.
- **FR-016**: The review MUST show all private lines only as a "Private" amount, including those of the signed-in member.
- **FR-017**: Completing the review MUST award that month's badge to the household, once per month. The app MUST NOT check or record who was present.

**Mascot**

- **FR-018**: Each budget MUST have one Samoyed, an original illustration, shared by everyone in it. Owners, Admins and Members MUST be able to set its name (1–20 characters), collar colour and worn items. Until it is named, a neutral default MUST be used.
- **FR-019**: Its mood MUST be the first that applies:
  1. **Zoomies**: a celebration of FR-021 not yet seen by this member, shown once.
  2. **Asleep**: no check-in for 3 full days; tapping wakes it and opens quick add.
  3. **Puppy eyes**: a non-private envelope of the current month is over 100%; tapping opens the envelope with the largest overrun.
  4. **Smile**: checked in today or yesterday, and projected left over (spec 005 FR-008) is zero or more.
  5. **Calm**: all other cases, including no plan.
- **FR-020**: The coat MUST have 5 fluff levels, reached at streaks of 0, 3, 7, 14 and 30 days.
- **FR-021**: Celebrations MUST be triggered by: a month closed within budget (final left over of spec 005 FR-008 is zero or more), a goal milestone, and a new best streak of at least 7 days. A continuing record MUST be celebrated once per streak, when the previous best is passed.
- **FR-022**: Brushing the dog MUST confirm "nothing spent today" when the day has no check-in, and otherwise only play its reaction. An equivalent button MUST exist.
- **FR-023**: The mascot MUST also appear in the app's empty states and as an optional app icon chosen by each member for their own device. Members who turned the mascot off MUST see neutral versions.
- **FR-024**: Every mood MUST have a text label, and MUST be shown as a still pose when the device asks for reduced motion.

**Member settings and nudges**

- **FR-025**: Each member MUST be able to turn off, for themselves and per budget, the mascot, streak, bones and badges, challenges, year in review and nudges, each separately or all at once. This MUST NOT affect other members, the household's progress or any budget feature. Goals and the monthly review MUST remain available without their playful elements.
- **FR-026**: Nudges MUST be off until the member accepts them. A member MUST receive at most 1 nudge per day across all budgets, never between 21:00 and 9:00 in their device's time zone, at a time they can choose (19:00 by default). A day when the member received a month recap (spec 005 FR-029) MUST count as nudged.
- **FR-027**: Nudges MUST be sent only for, in priority order: (1) a month ready for review, at most twice per month; (2) no check-in today. After 3 check-in nudges in a row with no check-in by the household, they MUST slow to one per week until the next check-in.
- **FR-028**: A nudge MUST contain only the mascot's name and, when useful, the number of recurring payments expected but not recorded (spec 005 FR-016) that the recipient can see (e.g. "🐾 Ta dose de câlins : 2 transactions à noter aujourd'hui"). It MUST NOT contain amounts, labels or member names. This is a limited exception to spec 002 FR-042, for the mascot's name and this count only.

**Savings goals**

- **FR-029**: Owners, Admins and Members MUST be able to create, edit, archive and delete shared goals with a name (1–60 characters), a target amount, and optionally a target date and an amount already saved. Amounts MUST follow spec 003 FR-026. Changes MUST be recorded with who, when, old and new values.
- **FR-030**: Shared savings lines and non-private personal savings lines MUST be linkable to one goal at most, by those who can edit the line; the link MUST follow the recurring line from month to month. Private lines MUST NOT be linkable.
- **FR-031**: A goal's saved amount MUST equal its starting amount plus the actuals of its linked lines (spec 004 FR-022), to the cent. The dashboard's savings section (spec 005 FR-022) MUST show goals once they exist.
- **FR-032**: Milestones at 25, 50, 75 and 100% MUST each be celebrated at most once per goal; when several are passed at once, only the highest MUST be celebrated. Deleting a goal MUST NOT delete lines or transactions.

**Bones and sweeping leftovers**

- **FR-033**: During the review, users MUST be able to sweep the leftovers (planned − spent) of tracked shared envelopes into one or more goals. The total swept MUST NOT exceed the month's left over as it would be at closing (spec 005 FR-008), and nothing can be swept when that is zero or less.
- **FR-034**: A sweep MUST be recorded, per goal, as one ordinary savings transaction of the closing month, paid by the joint account by transfer, on a one-off shared savings line planned at 0 € and linked to that goal. It MUST therefore count exactly once in the month and in the jar, and MUST NOT change the envelopes' own figures. The app MUST state that it does not move money at the bank.
- **FR-035**: When a month closes, with or without the review, each non-private envelope with planned above 0 €, at least one transaction and spent ≤ planned MUST earn the household one bone, up to 10 per month. Bones MUST be shown as a household total, never per member. Months imported as Closed MUST NOT earn bones.

**Badges and cosmetics**

- **FR-036**: Badges MUST be awarded to the household, once each, with their date. Locked ones MUST state their condition and progress.
- **FR-037**: The first set MUST contain:
  - month reviewed (one per month);
  - first month planned (first month marked Active);
  - 3 months in a row closed with the review;
  - first savings goal reached;
  - 30-day streak;
  - 100 transactions recorded (excluding automatic and CSV-imported ones);
  - calm month (closed with unplanned spending at or below the threshold of spec 005 FR-015).
- **FR-038**: Badges and cumulative bones MUST unlock cosmetics: at least collars, bandanas, a winter coat and a snow background. Bones MUST NOT be spent. Seasonal items MUST be free for everyone in their season. A worn item that is no longer available MUST be replaced by the default.
- **FR-039**: When this feature first reaches a household, badges already deserved from existing records MUST be awarded without celebration; the streak MUST start from that day.

**Challenges**

- **FR-040**: Challenges MUST run only when an Owner, Admin or Member starts one for the household, with at most 2 at a time, and MUST be stoppable at any time.
- **FR-041**: Three types MUST exist: (1) **no spending** on a chosen category or shared line for a week; (2) **count**: an activity ticked by members, at most once per day, up to a goal within a week; (3) **spend less** on a chosen category or shared line, by a chosen percentage compared with the previous month, over one budget month. The three examples in the request MUST be provided ready to start.
- **FR-042**: Money saved MUST be: for types 1 and 2, the average weekly spending on the chosen category or line over the previous 4 weeks minus the challenge week's; for type 3, the previous month's spending minus this month's. It MUST never show below 0 €, MUST be labelled as an estimate, and MUST be omitted when no category was chosen or there is no earlier spending.
- **FR-043**: Challenge figures MUST exclude private lines and MUST NOT show who spent or ticked.

**Year in review**

- **FR-044**: From 1 January, a recap of the previous year MUST be available when at least 3 of its months are Closed. It MUST show total saved, best month (highest household savings), envelope champion (shared envelope within budget in the most months, ties to the smallest total overrun), longest streak and badges. It MUST be marked provisional while any month of that year is not Closed.
- **FR-045**: The recap MUST be shareable under spec 005 FR-027 and FR-028: preview first, private lines never detailed.

**Calculations, access and privacy**

- **FR-046**: Every figure of this feature MUST come from the shared calculations, be computed exactly to the cent for money, and be identical for every member.
- **FR-047**: All data of this feature MUST follow spec 002 access rules: only current people of the budget read it, Viewers cannot write, non-members are refused without learning that it exists. It MUST be part of the data export and be erased with the budget.
- **FR-048**: Private lines MUST NOT influence the mascot, bones, badges, challenges, goals or envelope champion in a way that reveals them; they count only within household totals.
- **FR-049**: Logs, analytics and error reports MUST NOT contain amounts, labels, goal names or the mascot's name. Measuring SC-001 and SC-002 MUST use only dates and yes/no facts per household.
- **FR-050**: All texts MUST be in French through the translation layer, and all states MUST be readable by a screen reader, at the largest text size, and without relying on color.

### Key Entities

- **Mascot**: One per budget. Name, collar colour, worn items. Its mood and fluff are derived, not stored.
- **Daily check-in**: A day of a budget that counts, because of a recorded transaction or a "nothing spent" confirmation. The streak, best streak and free passes are derived from check-ins.
- **Monthly review**: A review of one budget month: progress, chosen adjustments and sweeps, completion date.
- **Savings goal**: Shared target of a budget. Name, target, optional date, starting amount, linked savings lines, milestones celebrated, active or archived.
- **Bone**: Derived from one envelope that ended a closed month within budget.
- **Badge**: A household achievement, with its condition and date.
- **Cosmetic item**: Something the mascot can wear or a background, with its unlocking condition or season.
- **Challenge**: Type, category or line, goal, period, ticks, result, estimated money saved.
- **Member preferences**: Per member and budget: what is turned off, nudge permission and time.
- **Year in review**: Derived recap of one year of a budget.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: After a household's first 30 days, at least 70% of its active days include at least one logged transaction. An active day is one on which a member opened the app and which was not confirmed as "nothing spent".
- **SC-002**: At least 80% of closed months are closed with the review, excluding imported months.
- **SC-003**: The review takes under 5 minutes (median, at least 5 households, month of at least 25 lines).
- **SC-004**: Confirming "nothing spent today" takes under 5 seconds from opening the app.
- **SC-005**: Recording a transaction from app opening stays under 10 seconds (median, spec 004 SC-001) with every element of this feature turned on.
- **SC-006**: In 100% of randomly generated sequences of creations, edits and deletions (at least 1 000 per test run), rewards equal those computed from the remaining records alone.
- **SC-007**: For 100% of randomly generated months and goals (at least 1 000 per test run), jar, sweep, bone and challenge figures equal an independent recomputation, to the cent, and the month's totals still add up after a sweep.
- **SC-008**: No member ever receives more than 1 nudge per day or any nudge between 21:00 and 9:00, across all test cases.
- **SC-009**: In a review of every text and screen by at least 5 people who share a budget, none reports feeling blamed or compared with their partner.
- **SC-010**: No private line's label, category or existence can be deduced from this feature by another member beyond what spec 003 already shows, across all test cases.
- **SC-011**: With everything turned off, a member can complete every budget task of specs 003 to 005, with no element of this feature visible.

## Assumptions

- Budgets, roles and time zone come from spec 002; months, savings lines, closing and private lines from spec 003; transactions, envelopes and offline entry from spec 004; projected left over, alerts and sharing from spec 005.
- Stories can ship separately, in priority order. Stories 1 and 2 cover both habits and form the smallest useful release; story 6 needs stories 2 and 5.
- Savings goals did not exist (spec 005 left them to a separate feature). They are included here in their simplest form; saving plans, forecasts and interest are out of scope.
- The mascot is the same Samoyed for every household. Making it from a photo, or choosing another animal, is out of scope; "photo-inspired details" means the collar colour and items.
- Illustrations must be original and few enough to animate cheaply. The artwork is a dependency to be produced before story 3, and its file format is a planning decision.
- "A few days" without logging is 3 days; "night" is 21:00 to 9:00. These, the fluff levels and the milestones are fixed.
- "Together" is an invitation, not a check: one member can complete the review alone.
- Ticked challenges ("cook at home") rely on the household's word. They earn no bones or badges, so there is nothing to inflate.
- "Nothing spent today" also relies on the household's word: it is one tap a day at most, so fake transactions bring no advantage over it.
- A sweep is a declaration, like "Transfer done" in spec 005; the household makes the real transfer.
- Out of scope: leaderboards, comparison with other households, social feeds, in-app purchases, home-screen widgets and custom badges.
