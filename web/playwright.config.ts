import { defineConfig } from '@playwright/test';

const API = 3100;
const WEB = 4173;
const sizes = { phone: { width: 375, height: 812 }, desktop: { width: 1280, height: 800 } };
const browsers = ['chromium', 'webkit', 'firefox'] as const;

/** Every scenario in three browsers at a phone and a desktop width (FR-009, SC-001). */
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  retries: 0,
  forbidOnly: !!process.env.CI,
  reporter: [['list'], ['html', { open: 'never' }]],
  timeout: 30_000,
  use: { baseURL: `http://localhost:${WEB}`, locale: 'fr-FR', timezoneId: 'Europe/Paris', trace: 'retain-on-failure', serviceWorkers: 'block' },
  projects: browsers.flatMap((browserName) =>
    Object.entries(sizes).map(([size, viewport]) => ({ name: `${browserName}-${size}`, use: { browserName, viewport } })),
  ),
  webServer: [
    // The real backend on its own database (backend/test/support/browser-server.ts).
    { command: 'pnpm --filter two-cents-backend browser-server', url: `http://127.0.0.1:${API + 1}`, reuseExistingServer: !process.env.CI, env: { BROWSER_TEST_PORT: String(API) }, timeout: 60_000 },
    // The production build, on one origin with the API.
    { command: 'pnpm build && pnpm preview', url: `http://localhost:${WEB}`, reuseExistingServer: !process.env.CI, env: { API_URL: `http://127.0.0.1:${API}` }, timeout: 60_000 },
  ],
});
