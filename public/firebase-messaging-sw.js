/* eslint-disable no-undef */
/**
 * 2026-12-01: partner dashboard push notifications (src/lib/firebaseMessaging.ts).
 *
 * Firebase delivers a push here when no dashboard tab is visible; a visible tab gets it in the page
 * instead and shows a toast + sound. The backend sends data-only messages (type, orderId, title, body,
 * url), so this worker builds the notification itself.
 *
 * A service worker can't read Vite's .env, so the Firebase web config comes in this file's registration
 * URL (?apiKey=…&projectId=…&messagingSenderId=…&appId=…). The config is public by design.
 * The compat build is loaded from Google's CDN; keep its version equal to the "firebase" package version.
 */
// 2026-12-01: 13.4.0 = the installed "firebase" package (was 11.10.0, which didn't match it).
importScripts('https://www.gstatic.com/firebasejs/13.4.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/13.4.0/firebase-messaging-compat.js');

const params = new URL(self.location.href).searchParams;
const config = {
  apiKey: params.get('apiKey'),
  projectId: params.get('projectId'),
  messagingSenderId: params.get('messagingSenderId'),
  appId: params.get('appId'),
};

const ORDERS_URL = '/dashboard/orders';

if (config.apiKey && config.projectId && config.messagingSenderId && config.appId) {
  firebase.initializeApp(config);
  const messaging = firebase.messaging();

  messaging.onBackgroundMessage((payload) => {
    const data = payload.data || {};
    // One notification per order (tag): a reminder or cancellation replaces that order's earlier alert
    // instead of stacking up. New orders and reminders stay until the user acts on them.
    const urgent = data.type === 'RESTRO_NEW_ORDER' || data.type === 'RESTRO_ACCEPT_REMINDER';
    return self.registration.showNotification(data.title || 'USTART', {
      body: data.body || '',
      icon: '/icon.png',
      tag: data.orderId ? `order-${data.orderId}` : undefined,
      renotify: true,
      requireInteraction: urgent,
      // 2026-12-01 (user request: a sound with the tab closed): a worker can't play our chime, so the
      // notification is explicitly not silent - the OS plays its notification sound (OS settings decide).
      silent: false,
      data: { url: data.url || ORDERS_URL },
    });
  });
}

// Clicking the notification focuses an open dashboard tab (and moves it to the orders page) or opens one.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || ORDERS_URL, self.location.origin);
  event.waitUntil((async () => {
    const tabs = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const tab of tabs) {
      if (new URL(tab.url).origin === target.origin) {
        await tab.focus();
        if ('navigate' in tab) {
          try {
            await tab.navigate(target.href);
          } catch {
            // navigate() fails on tabs this worker doesn't control; the focused tab is enough
          }
        }
        return;
      }
    }
    await clients.openWindow(target.href);
  })());
});
