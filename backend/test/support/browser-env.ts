// Environment of browser-server.ts. Import it before anything that loads the app.
import './test-env';

export const SERVER = 'postgres://two_cents:two_cents@localhost:5443';
export const DATABASE = 'two_cents_test_browser';
const origin = process.env.BROWSER_TEST_ORIGIN ?? 'http://localhost:4173';
Object.assign(process.env, {
  DATABASE_URL: `${SERVER}/${DATABASE}`,
  WEB_ORIGIN: origin,
  APP_LINK_BASE_URL: origin,
  // The built app, on one origin with the API as in production.
  WEB_DIST_DIR: `${__dirname}/../../../web/dist`,
});
