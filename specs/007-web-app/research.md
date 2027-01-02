# Research: Two Cents on the Web

Versions were read from the npm registry on 2027-01-01. Anything marked **To verify** has not been tried yet and is checked by the task that uses it.

## R1. A separate React app, not Expo's web export

- **Decision**: React rendering HTML in `web/`, built with Vite 8, routed by React Router 8 in the browser. No server rendering.
- **Rationale**: Everything sits behind sign-in, so search visibility and server rendering bring nothing. Side navigation, lists with details, keyboard use and semantic HTML are natural in HTML.
- **Alternatives considered**: Expo web export (reuses screens, but sheets, alerts and action sheets need replacing anyway, and the code would stay tied to the app being retired); Next.js (a second server, for no gain); TanStack Router (typed search parameters, but we keep few of them).

## R2. Using the shared package

- **Decision**: Vite, Vitest and the `web/` type check all resolve `@two-cents/shared/*` to the package's TypeScript source.
- **Rationale**: The package builds to CommonJS, which bundlers cannot trim well. Source also avoids a rebuild after each change. The backend and phone keep using `dist`.
- **Alternatives considered**: a second ES module build (one more output to keep in step).
- **To verify** in the first task: a production build and a test that both import `contracts` and `domain`.

## R3. Styling: Tailwind CSS 4 and shadcn/ui

- **Decision**: The phone tokens become CSS variables and the Tailwind theme. Default Tailwind colours are removed, so a one-off colour does not compile into anything. shadcn/ui components, on Radix, are added one by one: dialog, sheet, dropdown menu, select, tabs, tooltip, popover, checkbox, switch, toast.
- **Rationale**: Accepted by the owner. Radix provides focus handling, Escape and screen reader roles.
- **Own components**: amounts, keypad, cards, progress bars, charts, Samoyed.
- **Dark mode**: follows `prefers-color-scheme`; no switch, as on the phone.

## R4. Text colours and contrast

- **Finding**: In light mode, several phone colours fail 4.5:1 as text. Measured on white: muted 3.64, danger 3.39, success 2.55, info 2.69. Primary passes on white (4.64) but not on the page background (4.34). Dark mode passes, except primary on the success background (4.29).
- **Decision**: Keep these colours for shapes and icons of 24 px or more that pass 3:1, and add text shades in light mode:

| Token | Phone | Web text | On white | On page background |
|---|---|---|---|---|
| muted | `#8583A3` | `#656385` | 5.71 | 5.35 |
| danger | `#F0527A` | `#C02850` | 5.74 | 5.37 |
| success | `#14B886` | `#0B7A58` | 5.33 | 4.99 |
| info | `#2CA6EE` | `#0F6FA8` | 5.44 | 5.10 |
| primary | `#625EFC` | `#4A45E0` (existing `primaryDark`) | 6.52 | 6.11 |

- **Consequence**: Success, warning and info shapes are below 3:1 on white. Wherever such a shape carries meaning, it uses the text shade or has text beside it.
- This is the one intended visual difference from the phone app (FR-011 yields to Principle VIII).

## R5. Reusing phone code

- **Decision**: Copy platform-free files (API modules, query keys, mutations logic, import builders, filters, history sentences, Samoyed drawings, translations) with their tests, then adapt them. Rewrite the screens.
- **Rationale**: `mobile/` gets fixes only and will be deleted. Moving files would change a frozen app for a short-lived gain.
- **Consequence**: Until retirement, a fix in a copied file must be made twice. Every copied file is listed in the port's commit message.

## R6. Browser sessions

- **Decision**:
  - The browser sends `X-Two-Cents-Client: web` on sign-in routes. The server then puts the refresh token in an `HttpOnly`, `Secure`, `SameSite=Strict` cookie limited to `/v1/auth`, and leaves it out of the body.
  - A new route refreshes from the cookie. The access token stays in page memory and is sent as a bearer token, as today. No other route reads the cookie, so forged requests have nothing to use.
  - The cookie routes also require the custom header and a matching `Origin`.
  - Tabs take turns refreshing through the Web Locks API and share the new access token by `BroadcastChannel`.
  - **Grace rule**: for `web` sessions only, the previous refresh token is accepted for 60 seconds after a rotation, and rotates again. Later reuse still ends the session as theft.
- **Rationale**: Today any reuse ends the session (`RefreshSession`). In a browser, reloading during a refresh can lose the reply and its cookie, so the next request reuses the old token honestly.
- **Cost**: a stolen cookie could be used within those 60 seconds without detection. It is unreadable by page code, and the phone's rule is unchanged.
- **Opening links from emails**: `SameSite=Strict` does not block it: the cookie is only needed by requests the loaded page makes itself.
- **Signing out offline**: page code cannot delete an `HttpOnly` cookie. Local data is erased at once and a "sign-out to finish" mark is kept; the app ends the session before anything else when next online, and never restores it.
- **Alternatives considered**: tokens in `localStorage` (readable by any injected script, forbidden by Principle III); cookies for every request (needs forgery protection everywhere).

## R7. What is saved in the browser

- **Decision**: IndexedDB through `idb`, with three stores: saved figures, outbox, and app state. Same list of saved queries and 7-day limit as the phone.
- **Erasure**: one function empties the stores and informs other tabs. It runs on sign-out, session end, account deletion, and per budget on loss of access. The Back button shows nothing: pages render from memory, and a page restored by the browser checks the session again.
- **Storage may be cleared**: Safari deletes script-written storage of sites not used for 7 days, unless installed. The app asks for persistent storage once there is an unsent change, and always shows their count.
- **Private browsing**: if IndexedDB cannot be opened, the app works online and says that offline recording is unavailable.

## R8. Sending unsent changes once, with several tabs

- **Decision**: Each change is one outbox record (`create`, `patch`, `delete`, `receipt`, `paidAsPlanned`, `nothingSpent`). The screen updates when the record is saved, not when the server answers. One tab at a time, holding a Web Lock, sends records in order, with one scope per transaction as on the phone.
- **Exactly once**: the ids are chosen by the browser and the server already treats a repeated `PUT` as the same transaction. A record is deleted only after a definite answer.
- **Refusals** (4xx) stay in the outbox as "to resolve", with spec 004's rules. Network failures retry with the phone's delays.
- **Alternatives considered**: TanStack's saved mutations (one blob per client, last tab wins); Background Sync (not in Safari or Firefox).

## R9. Service worker and new versions

- **Decision**: `vite-plugin-pwa` with our own worker file. It stores the app's files only, never API responses. A new version waits; a message offers to reload. Unsent changes are safe in IndexedDB; an open form with typed text delays the message.
- **Rule**: outbox records carry a format number, and a new version must read the previous formats.

## R10. Layout

- **Decision**: One breakpoint at 1024 px (64rem: later when the browser's text is larger, so the columns still hold their words). Below it, the phone layout, centred with a maximum width. From it, side navigation, several columns and side panels.
- **Keeping typed text**: form state lives in the route, above the container that changes between sheet and side panel, so crossing the breakpoint loses nothing.
- **Destinations**: dashboard, plan, tracking, transactions, goals, months, members, settings, plus the budget switcher.
- **Shortcut**: `N` opens quick add when no field has focus. It can be turned off, as WCAG 2.2 requires for single-key shortcuts.

## R11. Sharing the monthly summary

- **Decision**: The preview is an HTML card. `html-to-image` makes the PNG and `pdf-lib` places it on one page. Share through the system menu when the browser can share files, otherwise download. Both libraries load only on that screen.
- **Versions**: both are pinned exactly. `html-to-image` stays at 1.11.13: 119 versions were published in December 2026 alone.
- **Font**: the app writes its own font into the picture. Left to do it, `html-to-image` inserts a `<base>` element, which the security policy refuses.
- **Checked** in Playwright's WebKit on 2027-01-01: the font is right; rounded corners are drawn square. **To verify** in Safari itself.

## R12. Web push

- **Decision**: `web-push` with our own VAPID keys, next to the Expo sender behind the existing `PUSH_SENDER` port. `push_device` holds either an Expo token or a browser subscription. Subscriptions refused as gone are deleted.
- **Security**: the browser gives the server an address to call. Only `https` addresses of the known push services are accepted (Google, Mozilla, Apple, Microsoft), so the server cannot be pointed at internal addresses.
- **Opening**: at each opening the browser registers again for the member who accepted, which also renews an expired subscription or one made with another server key. Sign-out ends it and closes what is shown.
- **Click**: the service worker sends the address to the open page, which moves by itself; loading the page again would lose what is being typed.
- **iPhone**: notifications exist only once the app is on the home screen; the setting explains it.
- The recurring "skipped" notification has no address today; it gets its budget's address.

## R13. Sign-in with Apple and Google

- **Google**: Google Identity Services gives an ID token for the web client ID the backend already accepts.
- **Apple**: Apple's script in pop-up mode gives an ID token whose audience is a **Services ID**, which the backend refuses today. It will accept both. The client used is stored with the Apple identity, because exchanging and revoking codes need the same one.
- **To verify**: that a member gets the same Apple identifier on web and phone once the Services ID is grouped with the app in the Apple portal. If not, sign-in falls back on the existing account-linking flow.
- Both scripts load on sign-in and confirmation screens only.

## R14. Serving and security headers

- **Decision**: When `WEB_DIST_DIR` is set, the backend serves the built app for every address outside `/v1` and `/.well-known`, in place of its `/l` and `/i` pages. In development, Vite forwards `/v1`.
- **Headers**: a content security policy limited to our origin plus Apple and Google sign-in, `no-referrer`, `noindex`, `nosniff`, no framing. Pages are `no-cache`; files with a hash are kept for a year; API answers are `no-store`, keeping `ETag` for revalidation by our own code.
- **Alternatives considered**: a separate static host (then a proxy is needed to keep one origin). It stays possible: nothing in the app depends on who serves it.
- **Open**: the domain and hosting provider. Neither blocks local work; Apple sign-in, push on phones and real email links need a public `https` address.

## R15. Tests

- **Decision**: Vitest for logic and components. Playwright for the journeys in the quickstart, on Chromium, WebKit and Firefox at 375 and 1280 px, against the real backend and test database. axe runs on every visited screen in light and dark mode.
- **Same figures** (SC-002): both apps use the same functions, so the test compares the rendered amounts with the API and shared functions for the Novembre 2026 example.

## R16. Retiring the phone app

- **Decision**: After full parity, a last phone version shows the web address and keeps sending unsynced transactions. The API keeps the phone's routes for at least 90 days after that version, which is how long an unused session lasts (spec 001 FR-021). Then the phone app leaves the stores, and `mobile/`, the Expo sender and the app link files are removed.
- **Limit**: phones that never update do not see the message, so an email to members with a phone session is sent as well.
- Needs the owner's explicit agreement; nothing in this feature starts it.
