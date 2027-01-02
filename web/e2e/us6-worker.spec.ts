/// <reference lib="webworker" />
import { expect, NOV, signIn, test } from './support/seed';

// The whole Chromium: the reduced one Playwright uses by default refuses every notification.
test.use({ serviceWorkers: 'allow', channel: async ({ browserName }, use) => use(browserName === 'chromium' ? 'chromium' : undefined) });

/** Spec 007 US6, with the app's real service worker. */
test('shows a notification, and a click opens its page in the same window', async ({ context, page, household, browserName }) => {
  test.skip(browserName !== 'chromium', 'Playwright only drives service workers in Chromium');
  await context.grantPermissions(['notifications']);
  await signIn(page, household.maelle);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  const receive = (message: object) =>
    worker.evaluate(async (data) => {
      const scope = self as unknown as ServiceWorkerGlobalScope;
      // Dispatched by hand: `waitUntil` only works for real events.
      const pending: Promise<unknown>[] = [];
      const fire = (type: string, over: object) => {
        const e = Object.assign(new Event(type), { waitUntil: (p: Promise<unknown>) => pending.push(p) }, over);
        scope.dispatchEvent(e);
      };
      fire('push', { data: { json: () => data } });
      await Promise.all(pending);
      const [shown] = await scope.registration.getNotifications();
      const seen = { title: shown.title, body: shown.body };
      fire('notificationclick', { notification: shown });
      await Promise.all(pending);
      return { ...seen, left: (await scope.registration.getNotifications()).length };
    }, message);

  const url = `/budgets/${household.budgetId}?month=${NOV}`;
  expect(await receive({ title: 'Novembre 2026 est clôturé', body: 'Voir le récap', url })).toEqual({ title: 'Novembre 2026 est clôturé', body: 'Voir le récap', left: 0 });
  await expect(page).toHaveURL(url);
  expect(context.pages()).toHaveLength(1);
  // Never another site, whatever was sent.
  await receive({ title: 'x', body: 'y', url: '//example.com/' });
  await expect(page).toHaveURL(/^http:\/\/localhost:4173\/(budgets\/[^/]+)?$/);
});
