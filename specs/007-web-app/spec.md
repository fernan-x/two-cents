# Feature Specification: Two Cents on the Web

**Feature Branch**: `007-web-app`

**Created**: 2027-01-01

**Status**: Draft

**Input**: User description: "I want to migrate the mobile app into a web app in react. Same feature and design adapted to mobile first and desktop design"

## Scope

"The phone app" below means the existing app. "The web app" means this feature. "Existing features" means what the phone app does today:

- Accounts, sign-in and profile (spec 001)
- Shared budgets, invitations, members and roles (spec 002)
- Monthly planning and spreadsheet import (spec 003)
- Transactions, envelopes, recurring rules, balances and CSV import (spec 004)
- Dashboard, trends, summary sharing and recap (spec 005)
- Gamification releases 1 and 2: streak, monthly review, Samoyed, preferences, savings goals (spec 006, stories 1 to 5)

The requirements of those specs keep applying on the web. This spec only states what is new or different.

## Clarifications

### Session 2027-01-01

- Q: What happens to the phone app? → A: It is retired once the web app offers every existing feature.
- Q: Should the web app have an app lock (Face ID or fingerprint)? → A: No, not in this feature.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Sign in from a browser and see how the month is going (Priority: P1)

A member opens Two Cents in the browser of their phone or computer, signs in with their existing account, and sees the same dashboard, with the same figures, as in the phone app. Someone without an account can sign up there.

**Why this priority**: Nothing else is usable without it, and seeing the month on a large screen is already valuable.

**Independent Test**: Sign in with an existing account on a phone browser and a desktop browser; compare every dashboard figure with the phone app for the same month.

**Acceptance Scenarios**:

1. **Given** an existing account with a budget, **When** the member signs in on the web by email, Apple or Google, **Then** they land on the dashboard of the month containing today, with the same figures as in the phone app.
2. **Given** a signed-in member, **When** they close the browser and return the next day, **Then** they are still signed in.
3. **Given** a signed-in member, **When** they open their list of sessions, **Then** the browser appears as a session they can recognise and end.
4. **Given** a member on a shared computer, **When** they sign out, **Then** no budget data can be seen on that browser, including with the Back button.
5. **Given** a person with no account, **When** they sign up on the web, **Then** they go through the same steps as on the phone: email confirmation, invitation code, then create or join a budget.

---

### User Story 2 - Record an expense in seconds (Priority: P1)

A member taps "+" on any main screen and records an expense with the amount keypad on a phone, or entirely with the keyboard on a computer. It works without a connection.

**Why this priority**: Recording spending is the habit the product depends on; it must be as fast on the web.

**Independent Test**: Record 10 transactions on a phone browser and 10 on a computer using only the keyboard, including some offline; time them and check each appears exactly once.

**Acceptance Scenarios**:

1. **Given** a member on a phone-sized screen, **When** they tap "+", **Then** the quick-add sheet opens with the amount ready to type.
2. **Given** a member on a computer, **When** they open quick add, **Then** they can enter the amount, label and line and save without using the mouse.
3. **Given** the web app was opened before and the connection is lost, **When** the member records a transaction, **Then** it is saved, marked "waiting to sync", kept if the browser is closed, and sent exactly once when the app is next open online.
4. **Given** a member recording a purchase, **When** they add a receipt, **Then** they can take a photo on a phone or choose an image file on a computer.
5. **Given** unsent transactions on this browser, **When** the member signs out, **Then** they are warned that these would be lost and can cancel.

---

### User Story 3 - Plan the month comfortably on a large screen (Priority: P1)

A couple sits at a computer to plan the month. Navigation is always visible, and the plan uses the width to show lines, each member's amounts and the totals together.

**Why this priority**: Planning is the longest task and the one that gains most from a large screen.

**Independent Test**: On a 1280-pixel-wide window, create a month from the previous one, edit lines and activate it; repeat on a 375-pixel-wide screen.

**Acceptance Scenarios**:

1. **Given** a month with 25 lines on a desktop screen, **When** the member opens the plan, **Then** lines, per-member amounts and "what's left" are visible together without horizontal scrolling.
2. **Given** a desktop screen, **When** the member edits a line, **Then** the editor opens beside or above the plan, which stays visible, and the totals update as they type.
3. **Given** a member editing a line, **When** they resize the window or rotate the device, **Then** the layout adapts and nothing they typed is lost.
4. **Given** two members viewing the same month, one on the web and one in the phone app, **When** one saves a change, **Then** the other sees it within 5 seconds.
5. **Given** a phone-sized screen, **When** the member opens the same plan, **Then** they get the same single-column layout as the phone app.

---

### User Story 4 - Follow links from emails and share addresses (Priority: P2)

Links for invitations, email confirmation, password reset and account deletion open in the browser and work at once, without installing anything.

**Why this priority**: It removes the biggest obstacle for the invited partner: installing an app first.

**Independent Test**: Send an invitation to a person without an account; they join the budget using only a browser.

**Acceptance Scenarios**:

1. **Given** an invited person without an account, **When** they open the invitation link, **Then** they can sign up and reach the invitation without re-opening the link.
2. **Given** a confirmation, reset or cancel-deletion link, **When** it is opened in a browser, **Then** the action can be completed there.
3. **Given** a member viewing a month, **When** they reload, bookmark the page or use Back and Forward, **Then** they return to the expected screen.
4. **Given** a signed-out member opening a link to a budget screen, **When** they sign in, **Then** they land on that screen.
5. **Given** a person who is not in a budget, **When** they open a link to one of its screens, **Then** they are refused without learning whether it exists.

---

### User Story 5 - Use every other existing feature (Priority: P2)

Members manage transactions, envelopes, recurring rules, balances, members, settings, savings goals, the monthly review and the Samoyed on the web as they do in the phone app.

**Why this priority**: The request is for the same features, but these can follow once the daily and monthly essentials work.

**Independent Test**: Go through the parity list of every phone app screen and action, and complete each on the web at phone and desktop widths.

**Acceptance Scenarios**:

1. **Given** the parity list, **When** each item is tried on the web, **Then** it can be completed with the same result and the same permissions.
2. **Given** a desktop screen, **When** the member browses transactions, **Then** the list and the selected transaction can be seen together.
3. **Given** a bank CSV or a spreadsheet on a computer, **When** the member chooses it or drops it on the import screen, **Then** the same review appears before anything is saved.
4. **Given** a closed month, **When** the member shares its summary, **Then** they see a preview, then can download the image or PDF, or use the device's share menu where there is one.
5. **Given** a Viewer, **When** they use the web app, **Then** they see no action they are not allowed to perform.

---

### User Story 6 - Keep it on the home screen and get reminders (Priority: P3)

A member adds Two Cents to their phone's home screen or computer, opens it like an app, and can accept notifications on that device.

**Why this priority**: It brings the web closer to the phone app, but every feature is usable without it.

**Independent Test**: Add the web app to an iPhone and an Android home screen, accept notifications, close a month, and check that the recap notification opens that month.

**Acceptance Scenarios**:

1. **Given** a supported browser, **When** the member installs the web app, **Then** it opens in its own window with the Two Cents name and icon.
2. **Given** a member who accepted notifications on this browser, **When** an event from specs 002, 005 or 006 occurs, **Then** they receive one notification without amounts that opens the right screen.
3. **Given** a browser that cannot receive notifications, or only once installed, **When** the member opens the notification setting, **Then** the app says so and explains what to do.

### Edge Cases

- **Unsupported browser**: a message in French names the supported browsers; no blank page.
- **First visit without a connection**: the browser's own error appears; offline use needs one earlier online visit.
- **Browser clears its stored data**: the member has to sign in again. Transactions already synced are safe; unsent ones are lost, so their count stays visible until they are sent.
- **Private browsing or blocked storage**: the app works online and says that offline recording is unavailable.
- **Several tabs open**: a change, sign-out or loss of access in one tab applies in the others, and an unsent transaction is never sent twice.
- **New version released while a tab is open**: the member is offered a reload; typed text and unsent transactions are kept.
- **Leaving a form with unsaved changes**, by Back or closing the tab: the member is asked to confirm.
- **Text enlarged to 200%** or a 320-pixel-wide screen: content reflows and nothing is cut off.
- **Budget with 6 members** on any width: every member's figures remain reachable.
- **Camera refused or absent**: the member can still choose a file.

## Requirements *(mandatory)*

### Functional Requirements

**Parity**

- **FR-001**: Every screen and action of the existing features MUST be available on the web, except those listed in FR-004. A parity list covering each phone app screen and action MUST be kept and fully checked before the feature is complete.
- **FR-002**: The web app MUST use the same accounts, budgets and data as the phone app, with no data migration or action by members.
- **FR-003**: Every figure MUST come from the same shared calculations as the phone app and be identical to the cent for the same data.
- **FR-004**: These phone-only features MUST be replaced as follows: haptic confirmation by a visual one (and vibration where available); the alternative app icon, app lock (spec 001, story 5) and hiding the screen in the app switcher are dropped.
- **FR-005**: Once the web app reaches parity, the phone app MUST be retired. Members MUST be told in the phone app beforehand, with the web address, and MUST be able to send any transaction still waiting to sync before it stops working.

**Layout and design**

- **FR-010**: The web app MUST be designed for phone-sized screens first and MUST be fully usable from 320 pixels wide upwards, without horizontal page scrolling.
- **FR-011**: On phone-sized screens, the layout, colours, typography, icons, illustrations and wording MUST match the phone app, except text colours that are too pale to meet SC-008, which MUST be darkened.
- **FR-012**: On desktop-sized screens, the main destinations (dashboard, plan, tracking, transactions, goals, months, members, settings) and the budget switcher MUST be permanently visible in a side navigation.
- **FR-013**: On desktop-sized screens, the dashboard MUST arrange its sections in several columns, and lists MUST show the selected item beside them. Text and forms MUST keep a readable width rather than stretch.
- **FR-014**: Sheets that slide up on phones MUST appear as dialogs or side panels on desktop, closable with Escape and returning focus to where it was.
- **FR-015**: The "+" control MUST be reachable from every main screen at every width, for Owners, Admins and Members.
- **FR-016**: Light and dark modes MUST follow the device setting, and motion MUST be reduced when the device asks for it.
- **FR-017**: Resizing or rotating MUST NOT lose typed text, the open item or the reading position.

**Browser behaviour**

- **FR-020**: Each screen MUST have its own address that survives reload, bookmarks, and Back and Forward. Addresses MUST NOT contain amounts, labels or names.
- **FR-021**: Email and invitation links MUST open and complete in the browser. An installed phone app MAY still open them.
- **FR-022**: Opening an address while signed out MUST lead to sign-in, then to that address.
- **FR-023**: Every action MUST be possible with a keyboard alone, with visible focus and a logical order.
- **FR-024**: Files to import and receipts MUST be selectable from the device; on desktop they MUST also be accepted by drag and drop.

**Sessions and privacy**

- **FR-030**: Signing in, staying signed in, listing and ending sessions MUST follow spec 001, each browser counting as one device.
- **FR-031**: Long-lived session secrets MUST NOT be readable by code running in the page, and requests forged by other sites MUST be refused.
- **FR-032**: Signing out, losing access to a budget or having the session ended MUST erase the corresponding budget data from that browser in every tab. When the session ended without the member signing out, unsent changes MUST be kept, hidden, until the same member signs in again.
- **FR-033**: The web app MUST NOT offer an app lock. Settings MUST NOT mention it, and members protect access with their device's own lock and by signing out.
- **FR-034**: Pages showing budget data MUST NOT be indexable by search engines or storable by shared caches, and MUST NOT load third-party trackers.

**Offline and freshness**

- **FR-040**: After one online visit, the web app MUST open without a connection, show the last known data with its time, and allow what the phone app allows offline: recording, editing and deleting transactions, and "nothing spent today".
- **FR-041**: Unsent changes MUST survive closing the browser, be sent exactly once when the app is next open online, and follow spec 004's conflict rules.
- **FR-042**: A member MUST be warned before signing out with unsent changes.
- **FR-043**: Members MUST be offered a new version when one is available, without losing typed text or unsent changes.

**Installation and notifications**

- **FR-050**: The web app MUST be installable on phones and computers where the browser allows it.
- **FR-051**: Members MUST be able to accept or refuse notifications per browser, only after an action of their own. The content and frequency rules of specs 002, 005 and 006 apply. A member using both apps on one phone MAY receive a notification on each.

**Compatibility and language**

- **FR-060**: The web app MUST support the current and previous major versions of Chrome, Safari, Edge and Firefox on computers, Safari on iPhone and iPad, and Chrome on Android.
- **FR-061**: All text MUST go through the translation layer and be available in the same languages as the phone app.
- **FR-062**: Phone app versions already installed MUST keep working until the retirement described in FR-005.

### Key Entities

No new household data. Two existing notions extend to browsers:

- **Session**: also represents a signed-in browser, with a recognisable name such as "Safari on iPhone".
- **Notification device**: also represents a browser that accepted notifications, linked to one session and removed when that session ends.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of the parity list can be completed on the web at both a 375-pixel and a 1280-pixel width.
- **SC-002**: For 100% of compared months, every figure on the web equals the phone app's, to the cent.
- **SC-003**: The median time to record a transaction, from tapping "+" to confirmation, is under 10 seconds on a phone browser and on a computer using only the keyboard (at least 5 participants, 10 transactions each).
- **SC-004**: On a normal mobile connection, the dashboard's headline numbers are readable in under 3 seconds on a first visit when signed in, and under 1 second on later visits.
- **SC-005**: An invited person without an account joins the budget using only a browser in under 2 minutes (median), excluding the wait for the email.
- **SC-006**: 100% of at least 100 transactions recorded offline are synced exactly once, including with several tabs and interrupted syncs.
- **SC-007**: A change made in one app appears in the other within 5 seconds in at least 95% of attempts.
- **SC-008**: Every screen meets WCAG 2.2 level AA in light and dark mode, at 200% text size, with a keyboard alone and with a screen reader.
- **SC-009**: At least 4 of 5 participants who know the phone app complete planning a month on a computer without help.

## Assumptions

- "Same design" means the same visual identity and the phone layout on small screens; desktop layouts are new, since none exist today.
- The unbuilt parts of spec 006 (bones, badges, challenges, year in review) are not included. If they are built later, the web app needs them too.
- The existing service and shared calculations are reused. Only changes needed for browsers are expected: sessions, notifications and links.
- The web app needs a public secure address. Choosing the domain and hosting belongs to planning.
- Apple and Google sign-in need web settings in the owner's Apple and Google developer accounts.
- Browsers do not reliably send data once closed, so syncing waits for the next opening. This differs slightly from the phone app.
- Reminders on iPhone require adding the web app to the home screen first.
- The web app sits behind sign-in; a marketing site and search visibility are out of scope.
- The constitution was amended to v3.0.0 for this feature: the web app becomes the product, and the phone app receives fixes only until its retirement.
