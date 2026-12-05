import { api } from '@/api/axios';
import { type RestroOrderDto, toOrder } from './orderMapper';
import type { Order } from '@/types/dashboardTypes';

/**
 * 2026-11-16: restaurant order APIs (ustart-backend /api/v1/restro/orders, contract in
 * docs/integration-docs/restro-orders.md). Replaces the mock order data. Every action returns the updated
 * order, which the backend also pushes on the order stream; the store upserts it either way.
 * restroId undefined = every outlet the caller can see (the header's "All Locations").
 */
export type OrderListTab = 'ACTIVE' | 'NEW' | 'PREPARING' | 'READY' | 'COMPLETED' | 'ALL';

export interface OrderCounts {
    restroId: string | null;
    newOrders: number;
    preparing: number;
    ready: number;
}

const BASE = '/api/v1/restro/orders';

/**
 * 2026-12-01: order history (GET /api/v1/restro/orders/history). Outcome is from the restaurant's side; the
 * seller view ends at pickup, so anything picked up counts as COMPLETED.
 */
/** TanStack Query key prefix for history pages (removed on logout: they hold customer names). */
export const ORDER_HISTORY_KEY = 'orderHistory';

export type OrderOutcome = 'ALL' | 'COMPLETED' | 'REJECTED' | 'CANCELLED' | 'NOT_ACCEPTED';

export interface OrderHistoryQuery {
    restroId?: string;
    from: string; // yyyy-MM-dd (IST day, inclusive)
    to: string;
    outcome: OrderOutcome;
    q?: string; // 10-digit mobile, order id, or part of the customer's name
    page: number;
    size: number;
}

export interface OrderHistorySummary {
    from: string;
    to: string;
    orders: number;
    completed: number;
    rejected: number;
    cancelled: number;
    notAccepted: number;
    completedOrderValue: number;
}

/**
 * 2026-12-05 (user request): the dashboard home's stat cards, GET /api/v1/restro/orders/stats. Today (IST):
 * completed orders, their value and average (null with no orders); rating of the outlet or, for all outlets,
 * the average of each rated outlet's rating (each outlet counts the same) - count and average null when there are no ratings yet.
 */
export interface DashboardStats {
    day: string;
    orders: number;
    revenue: number;
    averageOrderValue: number | null;
    rating: { count: number | null; average: number | null };
}

/** Query key of the stat cards; removed on logout (one brand's figures). */
export const DASHBOARD_STATS_KEY = 'restroDashboardStats';

export interface OrderHistoryRow {
    order: Order;
    outcome: Exclude<OrderOutcome, 'ALL'>;
}

/** Same rules as the backend's RestroOrderOutcome (status codes in orderMapper). */
const outcomeOf = (dto: RestroOrderDto): Exclude<OrderOutcome, 'ALL'> => {
    if ((dto.status === 10 || dto.status === 12) && dto.restroStatus === 6) return 'NOT_ACCEPTED';
    if (dto.status === 9 || dto.status === 11) return 'REJECTED';
    if (dto.status === 10 || dto.status === 12) return 'CANCELLED';
    return 'COMPLETED';
};

export const ordersApi = {
    list: async (tab: OrderListTab, restroId: string | undefined, page: number, size: number)
        : Promise<{ orders: Order[]; totalItems: number; hasMore: boolean }> => {
        const { data } = await api.get(BASE, { params: { tab, restroId, page, size } });
        return {
            orders: (data.items as RestroOrderDto[]).map(toOrder),
            totalItems: data.totalItems,
            hasMore: data.hasMore,
        };
    },
    accept: async (orderId: string, prepTimeMinutes: number): Promise<Order> =>
        toOrder((await api.post(`${BASE}/${orderId}/accept`, { prepTimeMinutes })).data),
    reject: async (orderId: string, reason: string): Promise<Order> =>
        toOrder((await api.post(`${BASE}/${orderId}/reject`, { reason })).data),
    extendPrep: async (orderId: string, minutes: number): Promise<Order> =>
        toOrder((await api.post(`${BASE}/${orderId}/extend-prep`, { minutes })).data),
    markReady: async (orderId: string): Promise<Order> =>
        toOrder((await api.post(`${BASE}/${orderId}/ready`)).data),
    cancel: async (orderId: string, reason: string): Promise<Order> =>
        toOrder((await api.post(`${BASE}/${orderId}/cancel`, { reason })).data),
    /** 2026-12-05: stat cards; restroId undefined = all the brand's outlets. */
    stats: async (restroId: string | undefined): Promise<DashboardStats> => {
        const { data } = await api.get<DashboardStats>(`${BASE}/stats`, { params: { restroId } });
        return data;
    },

    history: async ({ q, ...params }: OrderHistoryQuery)
        : Promise<{ rows: OrderHistoryRow[]; totalItems: number; hasMore: boolean; summary: OrderHistorySummary }> => {
        const { data } = await api.get(`${BASE}/history`, { params: { ...params, q: q?.trim() || undefined } });
        return {
            rows: (data.items as RestroOrderDto[]).map((dto) => ({ order: toOrder(dto), outcome: outcomeOf(dto) })),
            totalItems: data.totalItems,
            hasMore: data.hasMore,
            summary: data.summary,
        };
    },
};

/** Stream paths (api/sse.ts); restroId omitted = all outlets in scope. */
export const orderStreamPath = (restroId?: string) =>
    `${BASE}/stream${restroId ? `?restroId=${encodeURIComponent(restroId)}` : ''}`;
export const orderCountsStreamPath = (restroId?: string) =>
    `${BASE}/counts/stream${restroId ? `?restroId=${encodeURIComponent(restroId)}` : ''}`;
