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
};

/** Stream paths (api/sse.ts); restroId omitted = all outlets in scope. */
export const orderStreamPath = (restroId?: string) =>
    `${BASE}/stream${restroId ? `?restroId=${encodeURIComponent(restroId)}` : ''}`;
export const orderCountsStreamPath = (restroId?: string) =>
    `${BASE}/counts/stream${restroId ? `?restroId=${encodeURIComponent(restroId)}` : ''}`;
