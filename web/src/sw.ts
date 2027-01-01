/// <reference lib="webworker" />
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';

import { openNotification, showPush } from '@/features/notifications/worker';

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: (string | { url: string; revision: string | null })[] };

/**
 * Keeps the app's own files, so any page opens without network (research R9). Answers of the API are
 * never stored nor served from here: figures and unsent changes live in IndexedDB, where sign-out
 * erases them.
 */
precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();
registerRoute(new NavigationRoute(createHandlerBoundToURL('/index.html'), { denylist: [/^\/v1\//, /^\/\.well-known\//] }));

// A new version waits until the member accepts it: two versions never run over one page.
self.addEventListener('message', (e) => {
  if ((e.data as { type?: string } | null)?.type === 'SKIP_WAITING') void self.skipWaiting();
});

self.addEventListener('push', (e) => e.waitUntil(showPush(self, e.data)));
self.addEventListener('notificationclick', (e) => e.waitUntil(openNotification(self, e.notification)));
