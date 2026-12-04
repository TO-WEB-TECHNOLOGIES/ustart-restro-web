import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { InboxPush } from '@/lib/pushInbox';
import { NOTIFICATIONS_STORAGE_KEY } from './notificationStorageKey';

/**
 * 2026-12-03 (user request): the partner's notification list in the header bell - every order push this
 * browser received, newest first, with read / unread, "Mark all as read" and "Clear all".
 * - Fed by usePushNotifications: pushes that arrive with the tab visible, and the service worker's inbox
 *   (pushes that arrived with no visible tab, lib/pushInbox.ts).
 * - Saved in localStorage (user request) so it survives reloads and closing the browser. It holds only the
 *   push text and order id - no customer details.
 * - Capped at MAX_ITEMS (oldest dropped) so it can't grow without limit.
 * - Cleared on logout (AuthContext.logout), like every dashboard store: on a shared computer the next
 *   account must not see this outlet's orders.
 */
export interface InboxNotification extends InboxPush {
    read: boolean;
}

export const MAX_ITEMS = 50;

interface NotificationInboxState {
    items: InboxNotification[];
    add: (pushes: InboxPush[]) => void;
    markRead: (id: string) => void;
    markAllRead: () => void;
    clearAll: () => void;
    reset: () => void;
}

export const useNotificationInbox = create<NotificationInboxState>()(
    persist(
        (set) => ({
            items: [],
            add: (pushes) => {
                if (pushes.length === 0) return;
                set((state) => {
                    const known = new Set(state.items.map(i => i.id));
                    const fresh = pushes.filter(p => !known.has(p.id)).map(p => ({ ...p, read: false }));
                    return {
                        items: [...fresh, ...state.items]
                            .sort((a, b) => b.receivedAt - a.receivedAt)
                            .slice(0, MAX_ITEMS),
                    };
                });
            },
            markRead: (id) => set((state) => ({
                items: state.items.map(i => (i.id === id ? { ...i, read: true } : i)),
            })),
            markAllRead: () => set((state) => ({ items: state.items.map(i => ({ ...i, read: true })) })),
            clearAll: () => set({ items: [] }),
            reset: () => set({ items: [] }),
        }),
        { name: NOTIFICATIONS_STORAGE_KEY, storage: createJSONStorage(() => localStorage), version: 1 },
    ),
);

/** Where a notification leads: the order on the Orders page (tab picked + highlighted), else the list. */
export const notificationPath = (n: Pick<InboxPush, 'orderId' | 'restroId'>) => {
    if (!n.orderId) return '/dashboard/orders';
    const params = new URLSearchParams({ orderId: n.orderId });
    if (n.restroId) params.set('restroId', n.restroId);
    return `/dashboard/orders?${params}`;
};
