# Feature Specification: Monthly Dashboard

**Feature Branch**: `005-monthly-dashboard`

**Created**: 2026-12-31

**Status**: Draft

**Input**: User description: "The dashboard is the app's home screen. It answers in 5 seconds: 'How is this month going, for me and for us?' Content, top to bottom: month header (name, status, days left, switch between 'Us' and each member); headline numbers (household: income, planned, spent so far, projected left over; per member: what's left (planned), transfer to the joint account with a 'Transfer done' checkbox, personal spending so far); alerts (only when relevant, max 3: negative plan, envelope over 80%/100%, unplanned spending above a threshold, recurring payment expected but not recorded, who owes whom); envelopes (compact progress bars, tappable); planned vs actual by group and category; planned vs unplanned with top unplanned items; savings (per member, household rate, progress toward goals if any); last 5 transactions with 'see all'; trends (last 6 months of spent vs planned, income, savings, top 3 changed categories). Stories: open the app on the current month without extra tap; tap any number to drill down; view any past month (closed months show final figures); share a monthly summary image/PDF; optional end-of-month recap notification ('Novembre is closed: you saved 1 150 €, 3 envelopes stayed within budget'); one-tap creation from last month when there is no plan. Rules: all figures come from the same domain calculations as features 03/04; friendly empty states; text alternatives for charts; colors never the only signal. Success: loads in under 1 second from cache and refreshes in the background; both members can state 'what's left this month' without opening another screen."

## Clarifications

### Session 2026-12-31

- Q: May the end-of-month recap notification contain amounts, as in the requested example? → A: No. It only says that the month is closed and invites the member to see the recap; the results are shown on the dashboard it opens.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - See how this month is going on opening the app (Priority: P1)

A member opens the app and lands on the current month's dashboard. The top of the screen shows the month's name, its status and the days left, then the household's income, planned, spent so far and projected left over, then each member's what's left, transfer to the joint account and personal spending so far. A switch moves from "Us" to one member's view.

**Why this priority**: This is the question the dashboard exists to answer. With only this story, the household already has a useful home screen.

**Independent Test**: With the Novembre 2026 example (spec 003) and one unassigned transaction of 50,00 €, open the app on 12 November. Check that, with no tap, the dashboard shows income 4 990,00 €, planned 4 838,68 €, spent 50,00 €, projected left over 101,32 €, Maëlle's what's left −6,84 € with a warning, and Fabien's 158,16 €.

**Acceptance Scenarios**:

1. **Given** a signed-in member with a budget, **When** they open the app, **Then** the dashboard of the month containing today is shown in the "Us" view without any tap.
2. **Given** an Active month running from 1 to 30 November, **When** it is viewed on 12 November, **Then** the header reads "Novembre 2026", "Active" and "18 days left".
3. **Given** the "Us" view, **When** a member selects "Maëlle", **Then** the figures and sections that exist per member show Maëlle's, and the selected view is stated in text.
4. **Given** a dashboard opened before, **When** the member opens the app again, **Then** the last known figures appear at once and are replaced by fresh ones without blocking the screen.
5. **Given** the partner records a transaction, **When** the dashboard is open, **Then** the affected figures update within 5 seconds.
6. **Given** a member whose what's left is negative, **Then** it is shown with an icon and a text label, not by color alone.

---

### User Story 2 - Create the month when there is no plan (Priority: P1)

It is the first of the month and nobody has prepared the plan. Instead of empty figures, the dashboard says so and offers to create the month from the last one in one tap.

**Why this priority**: This happens every month. Without it, the home screen is blank exactly when the household needs guidance.

**Independent Test**: With Novembre 2026 present and no Décembre, open the app on 1 December and tap "Create from Novembre"; check that Décembre exists in Draft under spec 003's copy rules and that its dashboard is shown.

**Acceptance Scenarios**:

1. **Given** no month exists for today and an earlier one does, **When** a member with edit rights opens the dashboard, **Then** they are invited to create it from the most recent earlier month, named in the button, and one tap creates it and shows its dashboard.
2. **Given** the budget has no month at all, **Then** the dashboard explains what a month is and offers to start from scratch or import a spreadsheet.
3. **Given** a Viewer, **When** there is no plan, **Then** the dashboard says that no plan exists yet and offers no creation action.
4. **Given** both members tap "Create" at nearly the same time, **Then** only one month is created and both see it.
5. **Given** a month with a plan but no transactions, **Then** the sections that need transactions explain how to record one, and the planned figures stay visible.

---

### User Story 3 - Know what needs attention (Priority: P2)

Below the headline numbers, the member sees up to three alerts, most important first, and one compact progress bar per envelope. Tapping an alert or envelope opens what it is about.

**Why this priority**: This turns figures into action, while the headline numbers already answer the main question.

**Independent Test**: Create a month with a negative plan, one envelope at 105%, one at 85% and an open balance; check that exactly three alerts show in the documented order, that the fourth is reachable through "1 more", and that each opens the right screen.

**Acceptance Scenarios**:

1. **Given** nothing needs attention, **Then** no alert section is shown.
2. **Given** more than three alerts apply, **Then** the three highest in the FR-014 order are shown, with the number of others and a way to see them.
3. **Given** "Courses" planned 400 € with 420 € spent, **Then** its bar shows an icon and "over budget by 20,00 €", and an alert says the same.
4. **Given** an envelope at exactly 80%, **Then** no warning is shown; **Given** 80,1%, **Then** a warning is shown.
5. **Given** "Loyer" was recorded on 5 October and nothing is recorded on it by 9 November, **Then** an alert says that it is expected but not recorded.
6. **Given** Maëlle owes Fabien 23,40 €, **Then** an alert says so and opens the balance, where it can be marked settled.

---

### User Story 4 - Mark the transfer to the joint account as done (Priority: P2)

Each member sees how much to transfer to the joint account. After making the transfer at their bank, they tick "Transfer done", and their partner sees it.

**Why this priority**: The transfer is the one action every member must take each month, and today it is checked by asking.

**Independent Test**: As Maëlle, tick "Transfer done" at 1 862,52 €; check that Fabien sees it as done. Raise Maëlle's share of a shared line by 10 € and check that the dashboard says 10,00 € remains to transfer.

**Acceptance Scenarios**:

1. **Given** Maëlle must transfer 1 862,52 €, **When** she ticks "Transfer done", **Then** everyone in the budget sees it as done, with the date.
2. **Given** a transfer marked done, **When** the plan changes the amount, **Then** the mark is kept and the difference is shown ("10,00 € more to transfer" or "10,00 € too much transferred").
3. **Given** a mistaken tick, **When** the member unticks it, **Then** the transfer returns to not done, and both actions are recorded in the month's history.
4. **Given** another member's transfer, **Then** its state is visible but cannot be changed.

---

### User Story 5 - Drill down from any number (Priority: P2)

A member wonders where a figure comes from. They tap it and see the lines and transactions that add up to it.

**Why this priority**: Figures that can be checked are trusted. The dashboard is readable without it.

**Independent Test**: Tap every amount on a populated dashboard; check that each opens a list whose total equals the tapped figure to the cent, and that going back returns to the same place.

**Acceptance Scenarios**:

1. **Given** any amount on the dashboard, **When** it is tapped, **Then** the lines, incomes or transactions behind it are shown with a total equal to that amount.
2. **Given** the projected left over, **When** it is tapped, **Then** the breakdown shows income, what each line counts for and why (planned or actual), and unassigned spending.
3. **Given** a figure that includes another member's private lines, **When** it is tapped, **Then** they appear only as one "Private" amount.
4. **Given** the last 5 transactions, **When** "See all" is tapped, **Then** the month's full transaction list opens.

---

### User Story 6 - Understand where the money went (Priority: P2)

Scrolling down, the member compares planned with actual by group and category, sees how much spending was unplanned and on what, and sees what was saved.

**Why this priority**: This feeds the household's monthly discussion, but is not part of the 5-second answer.

**Independent Test**: On a month with known transactions, check every group, category, unplanned and savings figure against spec 003 and 004 figures for the same month.

**Acceptance Scenarios**:

1. **Given** tracked and untracked lines, **When** the comparison is shown, **Then** each group and category shows planned and actual as bars with amounts, and the number of lines not tracked.
2. **Given** 1 000 € of spending of which 150 € is unplanned, **Then** the section reads 15% unplanned and lists up to 3 largest unplanned transactions.
3. **Given** savings lines, **Then** each member's saved so far and planned savings are shown, with the household savings rate.
4. **Given** a savings line with no transaction, **Then** it is reported as not tracked rather than as 0 € saved.
5. **Given** a screen reader, **When** it reaches a chart, **Then** it reads a text alternative giving the same values.

---

### User Story 7 - Look back at past months and trends (Priority: P3)

A member moves to a past month to see how it ended, and scrolls to the trends to see six months of spending, income and savings and which categories changed most.

**Why this priority**: It needs several months of data before it is useful.

**Independent Test**: With 7 closed months, open the third; check that its figures equal those frozen at closing, that the trends end at that month, and that the three category changes match a manual calculation.

**Acceptance Scenarios**:

1. **Given** past months exist, **When** the member moves to one from the header, **Then** its dashboard is shown, and one tap returns to the current month.
2. **Given** a Closed month, **Then** figures are labelled final, "days left" is not shown, and "projected left over" becomes "left over".
3. **Given** fewer than 6 months of data, **Then** the trends show those available; **Given** only one, **Then** a message says that trends start next month.
4. **Given** restaurants cost 200 € last month and 280 € this month, **Then** the change reads "Restaurants +40%" with the amounts.

---

### User Story 8 - Share a monthly summary (Priority: P3)

A member shares the month as an image or a PDF, to send to their partner or keep for records.

**Why this priority**: Convenient, but the partner already sees the same dashboard.

**Independent Test**: Share a closed month as an image and as a PDF; check that both match the dashboard and contain no private line's label.

**Acceptance Scenarios**:

1. **Given** a month's dashboard, **When** the member chooses "Share", **Then** they pick image or PDF, see a preview, and send it with the device's usual sharing options.
2. **Given** the member has private lines, **Then** the summary shows them only as a "Private" amount, even though it is their own.
3. **Given** a month that is not Closed, **Then** the summary states that it is provisional and its date.

---

### User Story 9 - Receive a recap when a month is closed (Priority: P3)

A member who turned the recap on is notified when a month is closed. Tapping the notification opens that month's dashboard.

**Why this priority**: A pleasant closing ritual, not needed to manage the month.

**Independent Test**: Turn the recap on for Maëlle only and close Novembre; check that only Maëlle receives one notification, that it opens Novembre, and that reopening and closing again sends nothing more.

**Acceptance Scenarios**:

1. **Given** the recap is on, **When** anyone closes the month, **Then** the member receives one notification naming the month, without any amount, and tapping it opens that month's dashboard, which shows the amount saved and how many envelopes stayed within budget.
2. **Given** the recap is off (the default), **Then** no recap is sent.
3. **Given** a month already announced, **When** it is reopened and closed again, **Then** no second recap is sent.
4. **Given** the member left the budget, **Then** they receive no recap from it.

---

### Edge Cases

- **Custom month start day**: The current month and days left follow the budget's month start day, not the calendar month. On the last day, the header reads "last day".
- **Previous month still open**: The dashboard still opens on the month containing today; older months are reached from the header.
- **Past or future month not Closed**: A past one reads "ended, not closed" instead of days left; a future one shows its start date.
- **No income**: Rates and shares based on income show "—", and the unplanned spending alert is not raised.
- **Refunds**: They reduce spent figures, which may go below zero and are shown as is. If total spending is zero or negative, the unplanned share shows "—".
- **Spending on a planned line**: In the projection, it replaces the planned amount and adds to it only once it exceeds it, so it is never counted twice.
- **Nothing tracked**: "Spent so far" shows 0,00 € together with the number of lines not tracked, so it does not suggest that nothing was spent.
- **Offline**: The last known dashboard is shown with the time of its last update; transactions waiting to sync are counted and flagged. Month creation and "Transfer done" are unavailable, with an explanation.
- **Refresh fails**: The last known figures stay, with a discreet message and a retry.
- **First opening with no saved data and no connection**: A message explains that a connection is needed; no zero amounts are shown.
- **Category new this month**: A category with no spending in the comparison period reads "new" instead of a percentage.
- **One contributing member**: The switch and balances are hidden.
- **Up to 6 members and many envelopes**: Every member and envelope stays reachable, including at the largest text size.
- **Member who left**: They remain in the dashboards of the months they contributed to.
- **Access removed or signed out**: Saved dashboard data is erased from the device.

## Requirements *(mandatory)*

### Functional Requirements

**Home and header**

- **FR-001**: The dashboard MUST be the first screen of the active budget, opening on the month containing today in the "Us" view. Pending invitations and first-time onboarding (spec 002) keep their priority.
- **FR-002**: The header MUST show the month's name, its status as text, and the days left after today, using the budget's month start day.
- **FR-003**: Users MUST be able to switch between "Us" and each contributing member. In a member's view, headline numbers, savings, personal spending and recent transactions MUST be that member's; sections that exist only for the household MUST be labelled as such.
- **FR-004**: Users MUST be able to move to any existing month and return to the current one in one tap.
- **FR-005**: The "+" control (spec 004 FR-007) MUST be usable as soon as the dashboard appears, without waiting for figures to load.

**Figures**

- **FR-006**: Every figure MUST come from the shared calculations of specs 003 and 004. Figures this feature introduces (FR-008, FR-010, FR-019, FR-020, FR-024) MUST be added to those shared calculations, and the same figure MUST be identical on every screen, in the shared summary and for every member.
- **FR-007**: The "Us" view MUST show total household-counted income (non-counted income apart), total planned (spec 003 FR-029), total spent so far (spec 004 month actual, including unassigned) with the number of lines not tracked and the part that is savings, and projected left over.
- **FR-008**: Projected left over MUST equal household-counted income − the sum, over all lines, of the larger of planned and actual − unassigned transactions. For a Closed month, "left over" MUST use the actual of tracked lines and the planned amount of untracked lines.
- **FR-009**: For each contributing member, the "Us" view and that member's view MUST show what's left (planned), transfer to the joint account with its state (spec 003 FR-028), and personal spending so far. All members' what's left MUST be visible in the "Us" view without opening another screen.
- **FR-010**: Personal spending so far MUST equal the actual of the member's personal expense lines plus the personal transactions with no line that they paid.
- **FR-011**: Every amount MUST open the lines, incomes or transactions behind it, with a total equal to that amount.

**Transfer done**

- **FR-012**: Each contributing member MUST be able to tick and untick "Transfer done" for their own transfer while the month is not Closed; everyone in the budget MUST see its state and date. It MUST NOT create a transaction or change any other figure. Each change MUST be recorded in the month's history.
- **FR-013**: The amount at the time of ticking MUST be kept, and any later difference with the planned transfer MUST be shown.

**Alerts and envelopes**

- **FR-014**: The dashboard MUST show at most 3 alerts, with access to the others, in this order: (1) a member's what's left is negative; (2) an envelope is over 100%; (3) a recurring payment is expected but not recorded; (4) unplanned spending is above the threshold; (5) an envelope is over 80%; (6) a member owes another. Within a type, the largest amount comes first.
- **FR-015**: The unplanned spending alert MUST be raised when the month's unplanned spending exceeds 10% of household-counted income.
- **FR-016**: A recurring payment MUST be considered expected but not recorded when its line has no transaction this month more than 3 days after its expected day. The expected day is that of its active recurring rule or, without one, the day of its first transaction last month. Envelope lines without a rule are excluded.
- **FR-017**: A Closed month MUST show only the alerts for balances still open.
- **FR-018**: Each envelope MUST show its label, spent, remaining and a progress bar, with the warning and over-budget states of spec 004 FR-026, and MUST open its transactions.

**Analysis**

- **FR-019**: Planned and actual MUST be compared by group and by category. Uncategorized lines and unassigned transactions MUST each have their own row, and category totals MUST add up to the month's totals.
- **FR-020**: The unplanned share MUST equal unplanned transactions ÷ all transactions of the month, in amount, shown with up to 3 largest unplanned transactions.
- **FR-021**: The savings section MUST show, per member, planned savings (spec 003) and saved so far (actual of savings lines, shared ones divided by each line's planned shares with spec 003's remainder rule), and the household savings rate, planned and so far. Untracked savings lines MUST be reported as not tracked.
- **FR-022**: Progress toward savings goals MUST NOT be shown while the app has no savings goals; the section MUST read as complete without it.
- **FR-023**: The dashboard MUST show the month's 5 most recent transactions and a "See all" link.
- **FR-024**: Trends MUST cover up to 6 months ending with the month shown: spent vs planned, income, savings, and the 3 categories whose spending changed most in amount since the previous month, with percentage and amounts. For a month in progress, the comparison MUST use the same number of elapsed days of the previous month and say so.

**No plan and empty states**

- **FR-025**: When no month exists for today, users with edit rights MUST be able to create it in one tap from the most recent earlier month, under spec 003 FR-005 and FR-006. Without an earlier month, they MUST be offered to start from scratch or import.
- **FR-026**: Every empty section MUST say why it is empty and what to do next, or be hidden when no action would help.

**Sharing and recap**

- **FR-027**: Users MUST be able to share a month's summary as an image or a PDF after a preview. It MUST contain the month, its status, household and member headline numbers, envelopes, planned vs actual by group, and savings. Nothing MUST leave the device before the user confirms.
- **FR-028**: The summary MUST show private lines only as a "Private" amount, including the sharer's own.
- **FR-029**: Each member MUST be able to turn the recap on or off per budget, off by default. When a month is closed for the first time, members who turned it on MUST receive one notification opening that month's dashboard. Months created as Closed by import MUST NOT send one.
- **FR-030**: The recap notification MUST name only the closed month and invite the member to open its recap (e.g. "Novembre is closed. See your recap."). It MUST NOT contain amounts, envelope results or labels (spec 002 FR-042, spec 003 FR-045, spec 004 FR-050). The amount saved and the number of envelopes that stayed within budget MUST be shown on the closed month's dashboard that it opens.

**Freshness, privacy and accessibility**

- **FR-031**: The last known dashboard MUST be shown at once and refreshed in the background, without moving the reader's place. When it could not be refreshed, the time of its last update MUST be shown.
- **FR-032**: Dashboard access MUST follow specs 002 to 004; Viewers read only. Dashboard data saved on the device MUST be protected and erased on sign-out or loss of access.
- **FR-033**: Another member's private lines and their transactions MUST appear only within totals or as a "Private" amount. Their label, category and details MUST NOT appear in alerts, envelopes, categories, unplanned items, recent transactions, trends or drill-downs.
- **FR-034**: Every chart and progress bar MUST have a text alternative giving its values, and every state MUST be conveyed by an icon and text in addition to color.
- **FR-035**: Logs, analytics and error reports MUST NOT contain amounts or labels (constitution Principle III).

### Key Entities

- **Month dashboard**: A read-only view of one budget month, for the household or one member, derived from its plan and transactions. It holds no figures of its own.
- **Transfer mark**: Records that a member made their transfer for a month: member, month, amount at the time, date.
- **Alert**: A derived notice: type, subject, amount, and the screen it opens. It is not stored and disappears when its cause does.
- **Monthly summary**: An image or PDF made on request from a month's dashboard, with its date and whether it is provisional or final.
- **Recap preference**: Whether a member wants the recap for a budget, and which months were already announced.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In at least 95% of openings with previously loaded data, the headline numbers are readable in under 1 second.
- **SC-002**: At least 9 of 10 participants correctly state each member's "what's left this month" within 5 seconds of the dashboard appearing, without opening another screen.
- **SC-003**: For 100% of randomly generated months (at least 1 000 per test run, on the same variety as specs 003 and 004), every dashboard figure equals an independent recomputation and the same figure on the planning and tracking screens, to the cent.
- **SC-004**: 100% of amounts on the dashboard open a detail whose total equals the amount.
- **SC-005**: When no plan exists, a member goes from opening the app to the new month's dashboard in one tap and under 10 seconds.
- **SC-006**: A change made by one member appears on the other's open dashboard within 5 seconds in at least 95% of attempts on a normal mobile connection.
- **SC-007**: Recording a transaction from app opening stays under 10 seconds (median, spec 004 SC-001) with the dashboard as home screen.
- **SC-008**: With a screen reader or in grayscale, testers can state every warning, over-budget state and chart value (light and dark mode, largest text size).
- **SC-009**: No private line's label, category or detail appears in another member's dashboard or in any shared summary, across all test cases.

## Assumptions

- Budgets, roles and month start day come from spec 002; months, lines, incomes, savings and closing from spec 003; transactions, envelopes, balances and recurring rules from spec 004.
- **Savings goals do not exist in the app**. Creating and tracking them is a separate feature; this one only leaves room for their progress.
- The projection assumes that planned amounts not yet spent will be, so it is deliberately cautious.
- "Spent" includes money put on savings lines, as in spec 004's month actual, and the savings part is stated.
- Spending paid with meal vouchers counts as spent like any other, although voucher income is usually not household-counted; this can make the projection slightly pessimistic.
- The 10% unplanned threshold and 3-day delay are fixed; making them adjustable is out of scope.
- "Transfer done" is a declaration by the member. The app does not check it with a bank, and the joint account's balance is not tracked (spec 004).
- The recap is sent when someone closes the month, since months are never closed automatically (spec 003).
- Shared summaries are copies outside the app's control once sent; they do not update.
- Out of scope: customizing or reordering sections, comparing arbitrary periods, home-screen widgets, and scheduled reports.
