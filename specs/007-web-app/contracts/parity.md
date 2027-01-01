# Parity List: Phone App to Web App

All 59 phone screens (FR-001). The story says when each is delivered. Phone files are under `mobile/src/app/`.

**Actions**: this list covers screens. The task that ports a screen first reads its phone file and adds every action found there under "Actions", with a box each. The list is complete when every box of both parts is ticked at 375 px and at 1280 px (SC-001).

## US1: Sign in and dashboard

| Done | Address | Phone file | Desktop layout |
|---|---|---|---|
| ☑ | `/` | `(app)/index.tsx` | single column |
| ☑ | `/ (signed out)` | `(auth)/index.tsx` | single column |
| ☑ | `/budgets/:budgetId` | `(app)/budgets/[budgetId]/index.tsx` | 2 or 3 columns |
| ☑ | `/budgets/:budgetId/breakdown` | `(app)/budgets/[budgetId]/breakdown.tsx` | side panel |
| ☑ | `/budgets/:budgetId/menu` | `(app)/budgets/[budgetId]/menu.tsx` | side panel; the side navigation has the eight main destinations, the menu keeps the others |
| ☑ | `/budgets/new` | `(app)/budgets/new.tsx` | single column |
| ☑ | `/budgets/picker` | `(app)/budgets/picker.tsx` | single column |
| ☑ | `/forgot-password` | `(auth)/forgot-password.tsx` | single column |
| ☑ | `/i/:code` | `i/[code].tsx` | single column |
| ☑ | `/l/confirm` | `l/confirm.tsx` | single column |
| ☑ | `/l/link` | `l/link.tsx` | single column |
| ☑ | `/l/reset` | `l/reset.tsx` | single column |
| ☑ | `/link-account` | `(auth)/link-account.tsx` | single column |
| ☑ | `/login` | `(auth)/login.tsx` | single column |
| ☑ | `/onboarding/choose` | `(app)/onboarding/choose.tsx` | single column |
| ☑ | `/onboarding/join-code` | `(app)/onboarding/join-code.tsx` | single column |
| ☑ | `/settings` | `(app)/settings/index.tsx` | single column |
| ☑ | `/settings/sessions` | `(app)/settings/sessions.tsx` | single column |
| ☑ | `/sign-up` | `(auth)/sign-up.tsx` | single column |
| ☑ | `/welcome` | `(auth)/welcome.tsx` | single column |

## US2: Record an expense

| Done | Address | Phone file | Desktop layout |
|---|---|---|---|
| ☑ | `/budgets/:budgetId/transactions/new` | `(app)/budgets/[budgetId]/transactions/new.tsx` | dialog |
| ☑ | `/budgets/:budgetId/transactions/pending` | `(app)/budgets/[budgetId]/transactions/pending.tsx` | single column |

## US3: Plan the month

| Done | Address | Phone file | Desktop layout |
|---|---|---|---|
| ☑ | `/budgets/:budgetId/months` | `(app)/budgets/[budgetId]/months/index.tsx` | single column |
| ☑ | `/budgets/:budgetId/months/:monthStart` | `(app)/budgets/[budgetId]/months/[monthStart]/index.tsx` | table with members as columns |
| ☑ | `/budgets/:budgetId/months/:monthStart/history` | `(app)/budgets/[budgetId]/months/[monthStart]/history.tsx` | single column |
| ☑ | `/budgets/:budgetId/months/:monthStart/income` | `(app)/budgets/[budgetId]/months/[monthStart]/income.tsx` | single column |
| ☑ | `/budgets/:budgetId/months/:monthStart/line` | `(app)/budgets/[budgetId]/months/[monthStart]/line.tsx` | side panel beside the plan |
| ☑ | `/budgets/:budgetId/months/new` | `(app)/budgets/[budgetId]/months/new.tsx` | dialog |

## US4: Links

| Done | Address | Phone file | Desktop layout |
|---|---|---|---|
| ☑ | `/l/cancel-deletion` | `l/cancel-deletion.tsx` | single column |
| ☑ | `/pending-deletion` | `pending-deletion.tsx` | single column |

## US5: Everything else

| Done | Address | Phone file | Desktop layout |
|---|---|---|---|
| ☑ | `/budgets/:budgetId/goals` | `(app)/budgets/[budgetId]/goals/index.tsx` | single column |
| ☑ | `/budgets/:budgetId/goals/edit` | `(app)/budgets/[budgetId]/goals/edit.tsx` | dialog |
| ☑ | `/budgets/:budgetId/goals/history` | `(app)/budgets/[budgetId]/goals/history.tsx` | single column |
| ☑ | `/budgets/:budgetId/income` | `(app)/budgets/[budgetId]/income.tsx` | single column |
| ☑ | `/budgets/:budgetId/mascot` | `(app)/budgets/[budgetId]/mascot.tsx` | single column |
| ☑ | `/budgets/:budgetId/members` | `(app)/budgets/[budgetId]/members/index.tsx` | list and detail |
| ☑ | `/budgets/:budgetId/members/:membershipId` | `(app)/budgets/[budgetId]/members/[membershipId].tsx` | beside the list |
| ☑ | `/budgets/:budgetId/members/history` | `(app)/budgets/[budgetId]/members/history.tsx` | single column |
| ☑ | `/budgets/:budgetId/members/invite` | `(app)/budgets/[budgetId]/members/invite.tsx` | dialog |
| ☑ | `/budgets/:budgetId/months/:monthStart/envelope/:lineId` | `(app)/budgets/[budgetId]/months/[monthStart]/envelope/[lineId].tsx` | beside tracking |
| ☑ | `/budgets/:budgetId/months/:monthStart/review` | `(app)/budgets/[budgetId]/months/[monthStart]/review.tsx` | single column |
| ☑ | `/budgets/:budgetId/months/:monthStart/tracking` | `(app)/budgets/[budgetId]/months/[monthStart]/tracking.tsx` | single column |
| ☑ | `/budgets/:budgetId/months/:monthStart/transactions` | `(app)/budgets/[budgetId]/months/[monthStart]/transactions.tsx` | list and detail |
| ☑ | `/budgets/:budgetId/months/categories` | `(app)/budgets/[budgetId]/months/categories.tsx` | single column |
| ☑ | `/budgets/:budgetId/months/import` | `(app)/budgets/[budgetId]/months/import/index.tsx` | single column |
| ☑ | `/budgets/:budgetId/months/import/preview` | `(app)/budgets/[budgetId]/months/import/preview.tsx` | wide table |
| ☑ | `/budgets/:budgetId/months/templates` | `(app)/budgets/[budgetId]/months/templates.tsx` | single column |
| ☑ | `/budgets/:budgetId/recurring` | `(app)/budgets/[budgetId]/recurring/index.tsx` | list and detail |
| ☑ | `/budgets/:budgetId/recurring/edit` | `(app)/budgets/[budgetId]/recurring/edit.tsx` | beside the list |
| ☑ | `/budgets/:budgetId/settings` | `(app)/budgets/[budgetId]/settings/index.tsx` | single column |
| ☑ | `/budgets/:budgetId/settings/delete` | `(app)/budgets/[budgetId]/settings/delete.tsx` | single column |
| ☑ | `/budgets/:budgetId/share` | `(app)/budgets/[budgetId]/share.tsx` | single column |
| ☑ | `/budgets/:budgetId/transactions/:txnId` | `(app)/budgets/[budgetId]/transactions/[txnId].tsx` | beside the list |
| ☑ | `/budgets/:budgetId/transactions/import` | `(app)/budgets/[budgetId]/transactions/import/index.tsx` | single column |
| ☑ | `/budgets/:budgetId/transactions/import/review` | `(app)/budgets/[budgetId]/transactions/import/review.tsx` | wide table |
| ☑ | `/settings/delete-account` | `(app)/settings/delete-account.tsx` | single column |
| ☑ | `/settings/export` | `(app)/settings/export.tsx` | single column |
| ☑ | `/settings/profile` | `(app)/settings/profile.tsx` | single column |
| n/a | `/settings/security` | `(app)/settings/security.tsx` | dropped: it only held the app lock |

## Parts that are not screens

| Done | Part | Story |
|---|---|---|
| ☑ | "+" on every main screen | US2 |
| ☑ | Offline and sync banners, count of unsent changes | US2 |
| ☑ | Undo after deleting a transaction (10 seconds) | US5 |
| ☑ | Unconfirmed email banner | US1 |
| ☑ | "Someone else changed this" dialogs | US3 |
| ☑ | Updates from other members within 5 seconds | US1 |
| ☑ | Samoyed card, moods, celebrations, empty states | US5 |
| ☑ | Streak card and "nothing spent today" | US5 |
| ☑ | Recap and nudge settings, which ask for notifications when turned on | US5, US6 |
| ☐ | Notifications and the screens they open: done and tested on a computer, to check on real phones (scenario 19) | US6 |

## Dropped on purpose (FR-004, FR-033)

App lock and its screen, alternative app icon, hidden content in the app switcher.

## Actions

Checked against each phone file. An open box is what keeps its screen open above.

- ☑ Sign in, sign up, forgotten password, resend, reset, link an account by password or email
- ☐ Sign in with Google and Apple: built and unit tested, not yet tried with real accounts
- ☑ Invitation: open, accept, decline, retry, keep through sign-up, enter a code, skip
- ☑ Budgets: create, switch, restore a deleted one
- ☑ Dashboard: change month, view "us" or a member, breakdown of every figure, tick my transfer, retry
- ☑ Dashboard: mascot, streak, review invitation and badge, goals
- ☑ Menu: every entry, the dog's included
- ☑ Connected devices: sign out one, sign out the others after confirmation
- ☑ Sign out, with a warning when changes are unsent
- ☑ Account settings: profile, export, account deletion (US5)
- ☑ Quick add: keypad, refund, suggestion, line, sub-item, date, payer, method, planned, household, note, 3 photos, create the missing month
- ☑ Unsent changes: retry, abandon, reopen the month, record this month

- ☑ Plan: live summary, confirm incomes, validate, close, reopen, add, edit, delete and order lines, private lines as one sum, lines to check
- ☑ Line: group, type, split, periodic amounts, privacy, category, envelope and sub-items, scope, conflict, savings goal warning
- ☑ Incomes of a month: edit, add, delete, meal vouchers, confirm; history with "show all"
- ☑ Months: list, open, dashboard, use as a base; new month from previous, a month, a template or scratch
- ☑ Months and plan: links to tracking, transactions, templates, categories and import
- ☑ Goals: create, edit, date by month, link lines, archive and restore, delete after confirmation, history
- ☑ Dog: brush by button or by sliding, wake up, look at an envelope, celebrate for 3 seconds, name and collar
- ☑ Streak: "nothing spent" today or on an emptied day, offline included
- ☑ Motivation settings: dog, streak, badges, everything off
- ☐ Motivation settings: daily reminder and its hour, end-of-month message (US6)
- ☑ Review: four steps, adjustments for one month or from then on, resumed after a reload, one confirmation
- ☑ Share: preview, picture, one-page PDF; system menu or download

Different on the web, on purpose: a partner's change made while a line or income form is open is always asked about (the phone may overwrite it without asking); leaving a form with typed text asks first; abandoning a change asks first; photos can be removed before saving; the previous and next day buttons have a spoken name.
