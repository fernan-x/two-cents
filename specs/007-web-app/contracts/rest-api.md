# API Contract Changes: Two Cents on the Web

Additions only: requests and answers of installed phone apps do not change. Schemas live in `packages/shared/src/contracts`.

## Web sessions (`auth.ts`)

A web client sends `X-Two-Cents-Client: web`. With this header, these routes answer `WebAuthResult` instead of `AuthResult`, and set the cookie:

`POST /v1/auth/signup`, `/login`, `/apple`, `/google`, `/link/password`, `/link/confirm`

```ts
WebTokens     = { accessToken, accessTokenExpiresAt }        // no refreshToken
WebAuthResult = { tokens: WebTokens, me: Me }
```

| Route | Request | Answer |
|---|---|---|
| `POST /v1/auth/web/refresh` | cookie, no body | `200 { tokens: WebTokens }` and a new cookie; `401 SESSION_ENDED` with its reason and an expired cookie; `401 UNAUTHENTICATED` when there is no cookie |
| `POST /v1/auth/web/logout` | cookie, no body | `204` and an expired cookie, also when the session is already over |

`web/logout` uses the cookie, not the access token, so a sign-out made offline can be finished later (R6).

**Cookie**: `__Secure-tc_refresh`; `HttpOnly; Secure; SameSite=Strict; Path=/v1/auth; Max-Age` 90 days. In development over `http`: `tc_refresh` without `Secure`.

**Refused with `403`**: a request to `web/*`, or a sign-in with the web header, whose `Origin` is not in `WEB_ORIGIN`. New error code `ORIGIN_NOT_ALLOWED`, sent only to web clients.

**Device**: the existing `DeviceInfo`, with `platform: 'web'`.

Changing or resetting a password, ending sessions and deleting the account keep their current routes.

## Apple sign-in

`POST /v1/auth/apple` and `/reauthenticate` keep their shape. The identity token's audience may be `APPLE_BUNDLE_ID` or `APPLE_SERVICES_ID`. Apple's server notifications are accepted for both.

## Notifications (`push.ts`)

| Route | Request | Answer |
|---|---|---|
| `PUT /v1/me/push-devices/web` | `PutWebPushRequest` | `204`; `400` if the address is not a known push service or a key has the wrong size |
| `GET /v1/push/web-key` | | `200 { publicKey }`; `404` when push is not configured |
| `DELETE /v1/me/push-devices/current` | | unchanged, covers browsers too |

```ts
PutWebPushRequest = { endpoint: https URL (max 2048), keys: { p256dh, auth }, timeZone? }
```

The message sent to the browser is `{ title, body, url }`. Like today, it contains no amount.

## Addresses served by the backend

With `WEB_DIST_DIR` set:

| Address | Answer |
|---|---|
| `/v1/*`, `/.well-known/*` | unchanged |
| `/assets/*` | built files, kept for a year; `404` for a file of an older version |
| `/sw.js`, `/manifest.webmanifest` | `no-cache` |
| everything else, including `/l/*` and `/i/*` | the app's page, `no-cache` |

Without it, `/l/*` and `/i/*` keep today's pages.

## Configuration

| Variable | Use |
|---|---|
| `WEB_ORIGIN` | allowed origin(s), e.g. `http://localhost:5173` |
| `WEB_DIST_DIR` | folder of the built app; empty in development |
| `APPLE_SERVICES_ID` | Apple web client; empty hides the button |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | web push; all three or none, empty turns it off |
| `APP_LINK_BASE_URL` | existing; set to the web address so emails open the web app |

## Required tests

- Phone sign-in and refresh without the header: same answers as before, no cookie.
- Web answers never contain `refreshToken`.
- Wrong or missing `Origin`, or missing header: refused.
- Previous token within and after 60 seconds, for `web` and for `ios`.
- `PUT /push-devices/web` refused for `http`, private addresses and unknown hosts.
- The route coverage and authorisation tests include the new routes.
