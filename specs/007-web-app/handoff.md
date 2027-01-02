# Handoff: Two Cents on the Web

**Written**: 2027-01-02, on branch `007-web-app`. For whoever continues this feature.

## Where things stand

- **All six stories are built and tested automatically** (T001–T085), with every phone screen ported except the app lock, dropped on purpose.
- **Polish (phase 9)**: log privacy, old-browser message, large text, speed and `README.md` are done. What needs a person or a real device is below.
- **Phase 10, retiring the phone app, is not started.** It needs the owner's explicit agreement, twice (T094, T097).
- The app is not online: no domain or host is chosen.

## To do by hand

1. Choose a domain and host with `https`. Set `WEB_ORIGIN`, `APP_LINK_BASE_URL`, `WEB_DIST_DIR`, `TRUST_PROXY` and the `VAPID_*` keys ([README](../../README.md)).
2. Scenario 19 on an iPhone and an Android phone: install, accept notifications, close a month (T086).
3. Sign in with Google and Apple with real accounts.
4. Real Safari, Edge, the previous versions, iPad (T087); VoiceOver or NVDA, and the keyboard on every screen (T088).
5. SC-003, SC-005 and SC-009 with participants (T090).
6. The scenarios of [quickstart.md](./quickstart.md) beside the phone app (T093).
7. Replace the icon: `mobile/assets/images/icon.png`, and so `web/public/icons/`, is still Expo's default picture.

Results so far: [quickstart.md](./quickstart.md#results).

## Worth knowing

- The log holds no response headers and no text of database errors (`logger.module.ts`): the first carry the session cookie, the second what members typed. Keep it so; `backend/test/privacy.e2e-spec.ts` checks it.
- Breakpoints are in rem on purpose: with large text a computer shows the phone layout. `useIsDesktop` and `theme.css` must use the same width.
- The build writes a `.br` copy of each script. Only files of `/assets` are compressed, never the API.
- The first visit takes 2.8 s of the 3 s allowed. Load new libraries with `import()`.
- Playwright's WebKit misplaces the mouse on this macOS: use `click()` of `web/e2e/support/seed.ts`.
- The browser tests use their own database and a clock set to 16 November 2026 (`backend/test/support/browser-server.ts`).
- `web-push` stays on 3.6.7. Adding a package with `pnpm add` may move versions used by the phone app: read the lockfile changes.
