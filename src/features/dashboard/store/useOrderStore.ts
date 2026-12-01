import { create } from 'zustand';
import type { Order } from '../api/mockDashboard';
import { ordersApi, type OrderCounts } from '../api/ordersApi';
import type { StreamStatus } from '@/api/sse';

/**
 * 2026-11-16: live order state for the dashboard, fed by the backend's SSE streams (replaces the mock
 * data polled every 30 s).
 * - `orders`: the order stream for the outlet chosen in the header (AddressSelector). Replaced by each
 *   snapshot, then upserted by every event; finished orders stay in it until the next snapshot.
 * - `counts`: the always-open counts stream (sidebar badge + tab badges), server-computed.
 * - `completed`: the Completed tab, loaded from the API (not the stream): on opening the tab and again
 *   whenever an order finishes while the page is open. The seller's view ends at pickup (backend), so
 *   a completed order shows "picked up" at most and never changes after that.
 * Deliberately NOT persisted: orders carry customers' phone numbers and addresses, which must not sit in
 * localStorage, and live data would be stale on reload anyway (the stream snapshot refills it).
 * `scope` = the selected address id the data belongs to; a change of outlet clears it.
 */

export const ORDER_STATUS_GROUPS = {
    New: ['ORDER_CREATED_BY_CUSTOMER'],
    Preparing: ['ORDER_APPROVED_BY_RESTRO', 'DELIVERY_PARTNER_ASSIGNED', 'TIME_EXTENDED_BY_RESTRO', 'DELIVERY_PARTNER_AT_RESTRO'],
    Ready: ['ORDER_READY_BY_RESTRO'],
    // 2026-11-16: rejected and cancelled orders added - they belong in Completed like the backend's tab.
    Completed: ['ORDER_PICKED', 'DELIVERY_PARTNER_AT_STATION', 'DELIVERED', 'COMPLETED', 'CUSTOMER_NOT_RESPONDING',
        'UNDELIVERABLE_BY_DELIVER_PARTNER', 'ORDER_REJECTED_BY_RESTRO', 'CANCELLED_BY_CUSTOMER', 'CANCELLED_BY_RESTRO',
        'CANCELLED_BY_USTART'],
} as const;

// 2026-11-16: older builds persisted orders to localStorage ('order-storage'); drop that copy once, since
// orders now carry customers' phone numbers and addresses.
try {
    localStorage.removeItem('order-storage');
} catch {
    // storage unavailable (private mode etc.) - nothing to clean up
}

const EMPTY_COUNTS: OrderCounts = { restroId: null, newOrders: 0, preparing: 0, ready: 0 };

interface OrderState {
    scope: string | null;
    orders: Record<string, Order>;
    // 2026-11-16: full connection state (was a boolean) for the live indicator and the reconnect banner.
    streamStatus: StreamStatus;
    counts: OrderCounts;
    countsScope: string | null;
    completed: Order[];
    completedLoading: boolean;

    setSnapshot: (scope: string, orders: Order[]) => void;
    upsert: (order: Order) => void;
    setStreamStatus: (status: StreamStatus) => void;
    setCounts: (scope: string, counts: OrderCounts) => void;
    loadCompleted: (scope: string, restroId: string | undefined) => Promise<void>;
    reset: () => void;

    // Kitchen actions: call the API, then upsert the returned order (the stream sends it too).
    acceptOrder: (orderId: string, prepTime: number) => Promise<void>;
    rejectOrder: (orderId: string, reason: string) => Promise<void>;
    markReady: (orderId: string) => Promise<void>;
    cancelOrder: (orderId: string, reason: string) => Promise<void>;
    extendTime: (orderId: string, additionalMinutes: number) => Promise<void>;
}

const initialState = {
    scope: null,
    orders: {},
    streamStatus: 'connecting' as StreamStatus,
    counts: EMPTY_COUNTS,
    countsScope: null,
    completed: [],
    completedLoading: false,
};

export const useOrderStore = create<OrderState>()((set, get) => ({
    ...initialState,

    // A different outlet's snapshot also drops the previous outlet's Completed list.
    setSnapshot: (scope, orders) => set((state) => ({
        scope,
        orders: Object.fromEntries(orders.map((o) => [o.id, o])),
        completed: state.scope === scope ? state.completed : [],
    })),
    upsert: (order) => set((state) => {
        const completed = state.completed.some((o) => o.id === order.id)
            ? state.completed.map((o) => (o.id === order.id ? order : o))
            : state.completed;
        return { orders: { ...state.orders, [order.id]: order }, completed };
    }),
    setStreamStatus: (status) => set({ streamStatus: status }),
    setCounts: (scope, counts) => set({ countsScope: scope, counts }),

    loadCompleted: async (scope, restroId) => {
        set({ completedLoading: true });
        try {
            const { orders } = await ordersApi.list('COMPLETED', restroId, 0, 50);
            if (get().scope === scope || get().scope === null) {
                set({ completed: orders });
            }
        } finally {
            set({ completedLoading: false });
        }
    },

    reset: () => set(initialState),

    acceptOrder: async (orderId, prepTime) => get().upsert(await ordersApi.accept(orderId, prepTime)),
    rejectOrder: async (orderId, reason) => get().upsert(await ordersApi.reject(orderId, reason)),
    markReady: async (orderId) => get().upsert(await ordersApi.markReady(orderId)),
    cancelOrder: async (orderId, reason) => get().upsert(await ordersApi.cancel(orderId, reason)),
    extendTime: async (orderId, additionalMinutes) => get().upsert(await ordersApi.extendPrep(orderId, additionalMinutes)),
}));
