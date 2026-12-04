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
 *
 * 2026-12-03 (user request: a notification list in the dashboard):
 * - Every push this worker receives is also written to a small IndexedDB inbox (a worker has no
 *   localStorage). The dashboard moves it into its list (src/lib/pushInbox.ts) on load, when the tab comes
 *   back into view, and right away when a tab is open (this worker posts it a message).
 * - Clicking opens the order: /dashboard/orders?orderId=…&restroId=… (the Orders page picks the tab and
 *   highlights it). Built here from orderId, so the backend's plain url still works for older pushes.
 * - Pushes that carry a `notification` part (e.g. test messages from the Firebase console) are shown by the
 *   Firebase SDK itself, without our icon - we only record those, or the user would see them twice.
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
// Keep these three equal to src/lib/pushInbox.ts.
const INBOX_DB = 'ustart-push-inbox';
const INBOX_STORE = 'inbox';
const INBOX_MESSAGE = 'ustart-push-received';

/** The order page for a push (orders tab + highlight), or the orders list when it has no order. */
const orderUrl = (data) => {
  if (!data.orderId) return data.url || ORDERS_URL;
  const params = new URLSearchParams({ orderId: data.orderId });
  if (data.restroId) params.set('restroId', data.restroId);
  return `${ORDERS_URL}?${params}`;
};

const openInbox = () => new Promise((resolve, reject) => {
  const req = indexedDB.open(INBOX_DB, 1);
  req.onupgradeneeded = () => req.result.createObjectStore(INBOX_STORE, { keyPath: 'id' });
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});

/** Saves the push for the dashboard's list and tells any open dashboard tab to pick it up now. */
const recordPush = async (data, notification) => {
  try {
    const db = await openInbox();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(INBOX_STORE, 'readwrite');
      tx.objectStore(INBOX_STORE).put({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        type: data.type || null,
        orderId: data.orderId || null,
        restroId: data.restroId || null,
        title: data.title || (notification && notification.title) || 'USTART',
        body: data.body || (notification && notification.body) || '',
        receivedAt: Date.now(),
      });
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch (e) {
    // The list misses this one; the system notification is still shown.
    console.warn('Push not saved to the inbox', e);
  }
  const tabs = await clients.matchAll({ type: 'window', includeUncontrolled: true });
  tabs.forEach((tab) => tab.postMessage({ type: INBOX_MESSAGE }));
};

if (config.apiKey && config.projectId && config.messagingSenderId && config.appId) {
  firebase.initializeApp(config);
  const messaging = firebase.messaging();

  messaging.onBackgroundMessage((payload) => {
    const data = payload.data || {};
    const saved = recordPush(data, payload.notification);
    // The SDK already shows pushes that carry a notification part (Firebase console tests).
    if (payload.notification) return saved;
    // One notification per order (tag): a reminder or cancellation replaces that order's earlier alert
    // instead of stacking up. New orders and reminders stay until the user acts on them.
    const urgent = data.type === 'RESTRO_NEW_ORDER' || data.type === 'RESTRO_ACCEPT_REMINDER';
    const shown = self.registration.showNotification(data.title || 'USTART', {
      body: data.body || '',
      // The dashboard favicon (index.html). badge is left out: Android paints it as a one-colour mask.
      icon: '/icon.png',
      tag: data.orderId ? `order-${data.orderId}` : undefined,
      renotify: true,
      requireInteraction: urgent,
      // 2026-12-01 (user request: a sound with the tab closed): a worker can't play our chime, so the
      // notification is explicitly not silent - the OS plays its notification sound (OS settings decide).
      silent: false,
      data: { url: orderUrl(data) },
    });
    return Promise.all([saved, shown]);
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
