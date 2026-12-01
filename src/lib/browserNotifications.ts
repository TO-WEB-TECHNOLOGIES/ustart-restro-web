/**
 * 2026-11-30: the browser's notification permission, wrapped so the rest of the app never touches
 * `window.Notification` directly (it doesn't exist on older iOS Safari, and the API only works on HTTPS
 * or localhost).
 *
 * Phase 1 asks for permission. 2026-12-01 (phase 2): the alerts themselves are Firebase web push
 * (lib/firebaseMessaging.ts + public/firebase-messaging-sw.js), so they arrive with the tab hidden or the
 * browser in the background, not only while the dashboard is open.
 */

/** 'unsupported' = this browser / page can't show notifications at all. */
export type NotificationSupport = NotificationPermission | 'unsupported';

export const notificationSupport = (): NotificationSupport => {
    if (typeof window === 'undefined' || !('Notification' in window) || !window.isSecureContext) {
        return 'unsupported';
    }
    return window.Notification.permission;
};

/**
 * Asks the browser for permission. Browsers only allow this from a user's click, so call it from a button
 * handler. Resolves to the new state; a browser that already decided resolves at once without a prompt.
 */
export const requestNotificationPermission = async (): Promise<NotificationSupport> => {
    if (notificationSupport() === 'unsupported') return 'unsupported';
    try {
        return await window.Notification.requestPermission();
    } catch {
        // Very old Safari only supports the callback form.
        return new Promise(resolve => window.Notification.requestPermission(resolve));
    }
};

/**
 * Calls back when the user changes the permission from the browser's site settings (e.g. unblocks it via
 * the padlock), so the banner and the bell update without a reload. Returns the unsubscribe function.
 * Browsers without the Permissions API for notifications just never call back.
 */
export const watchNotificationPermission = (onChange: () => void): (() => void) => {
    let status: PermissionStatus | null = null;
    let cancelled = false;
    navigator.permissions?.query({ name: 'notifications' as PermissionName })
        .then(s => {
            if (cancelled) return;
            status = s;
            status.addEventListener('change', onChange);
        })
        .catch(() => {
            // Not supported for notifications in this browser - nothing to watch.
        });
    return () => {
        cancelled = true;
        status?.removeEventListener('change', onChange);
    };
};

/** A one-off notification confirming alerts work (shown right after the user allows them). */
export const showTestNotification = (title: string, body: string) => {
    if (notificationSupport() !== 'granted') return;
    try {
        new window.Notification(title, { body, icon: '/icon.png', tag: 'ustart-notifications-enabled' });
    } catch {
        // Android Chrome only allows notifications from a service worker; the permission is still set.
    }
};
