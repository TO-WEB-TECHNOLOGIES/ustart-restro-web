/**
 * 2026-12-03 (user request: a notification list in the dashboard): reads the pushes the service worker
 * received while no dashboard tab was visible (public/firebase-messaging-sw.js keeps them in IndexedDB,
 * because a worker has no localStorage). The dashboard moves them into its own list
 * (features/notifications/store/useNotificationInbox.ts) and empties this inbox.
 * Never throws: without IndexedDB (some private modes) the list just misses background pushes.
 */

// Keep these three equal to public/firebase-messaging-sw.js.
const INBOX_DB = 'ustart-push-inbox';
const INBOX_STORE = 'inbox';
/** The message the worker posts to open tabs when it saved a push. */
export const INBOX_MESSAGE = 'ustart-push-received';

/** One push as the worker stored it. */
export interface InboxPush {
    id: string;
    type: string | null;
    orderId: string | null;
    restroId: string | null;
    title: string;
    body: string;
    receivedAt: number;
}

const openInbox = () => new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(INBOX_DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(INBOX_STORE, { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
});

/** Returns every stored push and removes them, in one transaction (a push saved meanwhile waits for next time). */
export const takeInboxPushes = async (): Promise<InboxPush[]> => {
    if (typeof indexedDB === 'undefined') return [];
    try {
        const db = await openInbox();
        const pushes = await new Promise<InboxPush[]>((resolve, reject) => {
            const tx = db.transaction(INBOX_STORE, 'readwrite');
            const store = tx.objectStore(INBOX_STORE);
            let all: InboxPush[] = [];
            store.getAll().onsuccess = (e) => {
                all = (e.target as IDBRequest<InboxPush[]>).result;
                store.clear();
            };
            tx.oncomplete = () => resolve(all);
            tx.onerror = () => reject(tx.error);
        });
        db.close();
        return pushes;
    } catch {
        return [];
    }
};

/**
 * Logout: drop anything still waiting, so the next account on this browser doesn't inherit it.
 * 2026-12-04 (user request: notifications cleared on logout): also closes this site's notifications still
 * on screen (new-order alerts stay until clicked), so the next user can't open the previous outlet's orders.
 */
export const clearInboxPushes = async () => {
    await takeInboxPushes();
    try {
        const registration = await navigator.serviceWorker?.getRegistration('/');
        const shown = (await registration?.getNotifications()) ?? [];
        shown.forEach(n => n.close());
    } catch {
        // no service worker / notifications here: nothing on screen to close
    }
};
