/// <reference lib="webworker" />
import {
  cleanupOutdatedCaches,
  createHandlerBoundToURL,
  matchPrecache,
  precacheAndRoute,
} from 'workbox-precaching';
import { NavigationRoute, registerRoute, setCatchHandler } from 'workbox-routing';
import { NetworkOnly } from 'workbox-strategies';

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: (string | { url: string; revision: string | null })[];
};

cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);

// SPA navigations get the cached shell; the API is never cached.
registerRoute(
  new NavigationRoute(createHandlerBoundToURL('/index.html'), { denylist: [/^\/api\//] }),
);
registerRoute(({ url }) => url.pathname.startsWith('/api/'), new NetworkOnly());
setCatchHandler(async ({ request }) => {
  if (request.destination === 'document')
    return (await matchPrecache('/offline.html')) ?? Response.error();
  return Response.error();
});

self.addEventListener('message', (e) => {
  if ((e.data as { type?: string } | null)?.type === 'SKIP_WAITING') void self.skipWaiting();
});

// Web push (wired up server-side in T-055).
interface PushPayload {
  title: string;
  body?: string;
  url?: string;
  tag?: string;
  badge?: number;
}
self.addEventListener('push', (e) => {
  const data = (e.data?.json() ?? { title: 'ListOnce' }) as PushPayload;
  e.waitUntil(
    (async () => {
      await self.registration.showNotification(data.title, {
        body: data.body,
        tag: data.tag,
        icon: '/icons/icon-192.png',
        badge: '/icons/icon-192.png',
        data: { url: data.url ?? '/' },
      });
      const nav = self.navigator as unknown as { setAppBadge?: (n: number) => Promise<void> };
      if (data.badge !== undefined && nav.setAppBadge) await nav.setAppBadge(data.badge);
    })(),
  );
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = (e.notification.data as { url?: string } | null)?.url ?? '/';
  e.waitUntil(
    (async () => {
      const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const existing = wins.find((w) => new URL(w.url).origin === self.location.origin);
      if (existing) {
        await existing.focus();
        await existing.navigate(url);
      } else await self.clients.openWindow(url);
    })(),
  );
});
