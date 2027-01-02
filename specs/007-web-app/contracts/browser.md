# Browser Contract: Two Cents on the Web

## Addresses

- Same paths as the phone app, without its group folders: `/budgets/:budgetId/months/:monthStart`, `/settings/profile`, `/l/confirm?t=…`, `/i/:code`. The full list is in [parity.md](parity.md).
- `/` opens the last used budget, or "create or join".
- Allowed in an address: ids, month dates, view and filter names. Never amounts, labels, names or **search text**.
- The token of an `/l/*` link is removed from the address bar as soon as it is read.
- Signed out: the requested address is kept in memory for the sign-in, and only if it starts with a single `/`.
- Unknown address, or a budget the member is not in: the same "not found" screen.

## Layout

| | Below 1024 px (64rem) | From 1024 px (64rem) |
|---|---|---|
| Navigation | header and menu, as on the phone | permanent side navigation and budget switcher |
| "+" | floating button | floating button, and `N` |
| Sheets | slide up | dialog or side panel |
| Lists | full screen, then detail | list and detail side by side |
| Dashboard | one column | headline numbers full width, sections in 2 columns, 3 from 1440 px |
| Plan | phone layout | table: line, one column per member, total; "what's left" always visible |
| Forms and text | full width | at most 640 px wide |

With 5 or 6 members, the plan table scrolls inside its own area with the line names fixed; the page itself never scrolls sideways.

## Keyboard

- Everything is reachable with Tab; a "skip to content" link comes first.
- Escape closes the top dialog or panel and returns focus to what opened it.
- Quick add: focus starts on the amount; Enter saves from any field except the note.
- After a change of address, focus goes to the page title.
- Forms act just after their submit event (`web/src/lib/on-submit.ts`): WebKit 27.2 crashes when fields are added to a form while Enter submits it.

## Tabs of one browser

`BroadcastChannel('two-cents')` messages: `token` (new access token), `signed-out`, `budget-lost`, `outbox-changed`.

Locks: `tc-refresh` (one refresh at a time), `tc-sync` (one sender at a time).

## Service worker

- Stores the app's files at installation; answers any page address with the app's page when offline.
- Never stores or answers `/v1/*`.
- `push`: shows the title and text received. `notificationclick`: opens the address in an existing window if there is one, and only if it starts with a single `/`.
- A new version is activated only after the member accepts.

## Replaced phone features (FR-004)

| Phone | Web |
|---|---|
| Haptics | visible confirmation; short vibration where supported |
| Alerts and action sheets | dialogs and menus |
| Camera and photo library | file field that offers the camera on phones; drop area on desktop |
| Share sheet | system share when it accepts files, otherwise download |
| App lock, alternative icon, hidden app switcher | dropped |
