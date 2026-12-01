import { create } from 'zustand';
import {
    notificationSupport,
    requestNotificationPermission,
    type NotificationSupport,
} from '@/lib/browserNotifications';

/**
 * 2026-11-30: browser notification state for the dashboard, shared by the "turn on notifications" banner
 * and the header bell, so enabling from one updates the other at once.
 * - `permission`: the browser's current answer (read live, never stored - the browser owns it).
 * - `promptDismissed`: the user chose "Not now" on the banner.
 * 2026-12-01 (user decision): "Not now" is no longer saved (it was in sessionStorage, so the banner stayed
 * hidden after a refresh and even after logging out and in). It now only hides the banner until the page
 * is reloaded; while notifications aren't allowed the banner comes back on every load and login, and the
 * bell always keeps its Enable button.
 * Reset on logout (AuthContext.logout), like every dashboard store.
 */
interface NotificationState {
    permission: NotificationSupport;
    promptDismissed: boolean;
    refreshPermission: () => void;
    requestPermission: () => Promise<NotificationSupport>;
    dismissPrompt: () => void;
    reset: () => void;
}

/** sessionStorage key the old persisted version used; removed once so it doesn't linger. */
const LEGACY_STORAGE_KEY = 'notification-prompt';
try {
    sessionStorage.removeItem(LEGACY_STORAGE_KEY);
} catch {
    // storage blocked: nothing to clean up
}

export const useNotificationStore = create<NotificationState>()((set) => ({
    permission: notificationSupport(),
    promptDismissed: false,
    refreshPermission: () => set({ permission: notificationSupport() }),
    requestPermission: async () => {
        const permission = await requestNotificationPermission();
        set({ permission });
        return permission;
    },
    dismissPrompt: () => set({ promptDismissed: true }),
    reset: () => set({ promptDismissed: false, permission: notificationSupport() }),
}));
