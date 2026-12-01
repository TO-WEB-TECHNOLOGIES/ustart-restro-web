import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import {
    notificationSupport,
    requestNotificationPermission,
    type NotificationSupport,
} from '@/lib/browserNotifications';

/**
 * 2026-11-30: browser notification state for the dashboard, shared by the "turn on notifications" banner
 * and the header bell, so enabling from one updates the other at once.
 * - `permission`: the browser's current answer (read live, never persisted - the browser owns it).
 * - `promptDismissed`: the user chose "Not now" on the banner. User decision: sessionStorage, so the
 *   banner stays hidden for this tab's session and comes back in a new tab or after the browser restarts.
 *   The bell keeps an Enable button either way.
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

export const useNotificationStore = create<NotificationState>()(
    persist(
        (set) => ({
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
        }),
        {
            name: 'notification-prompt',
            storage: createJSONStorage(() => sessionStorage),
            // Only the dismissal is stored; the permission always comes from the browser.
            partialize: (state) => ({ promptDismissed: state.promptDismissed }),
        }
    )
);
