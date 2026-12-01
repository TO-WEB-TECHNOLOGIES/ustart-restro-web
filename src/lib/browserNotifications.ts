/**
 * 2026-11-30: the browser's notification permission, wrapped so the rest of the app never touches
 * `window.Notification` directly (it doesn't exist on older iOS Safari, and the API only works on HTTPS
 * or localhost).
 *
 * Phase 1 only asks for permission; the notification stream that actually shows order alerts comes next
 * (phase 2). Notifications driven by the dashboard's streams only work while a dashboard tab is open
 * (hidden or minimised is fine); alerts with the browser closed would need Web Push (phase 3).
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
