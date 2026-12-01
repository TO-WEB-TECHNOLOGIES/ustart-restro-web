import { useState, useEffect, useMemo, useCallback } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useRestaurantStore } from '../store/useRestaurantStore';
import { useOrderStore, ORDER_STATUS_GROUPS } from '../store/useOrderStore';
import { orderCountsStreamPath, orderStreamPath, type OrderCounts } from '../api/ordersApi';
import { toOrder, type RestroOrderDto } from '../api/orderMapper';
import { openSse, type StreamStatus } from '@/api/sse';
import { useAuth } from '@/context/AuthContext';
import { ALL_LOCATIONS_ID } from '@/types/storeTypes';

/**
 * 2026-11-16: live orders over the backend's SSE streams (replaces the mock polling of useOrderService).
 * The outlet comes from the header's AddressSelector: a specific outlet = that outlet's orders,
 * "All Locations" = every outlet the user can see (no restroId; outlet-level users are pinned to their
 * outlet by the backend anyway). Changing the outlet closes the streams and opens new ones.
 */

/** The header selection as a stream scope: scope key for the store, restroId for the API (undefined = all). */
export const useSelectedOutlet = () => {
    const selectedAddressId = useRestaurantStore(state => state.selectedAddressId);
    const scope = selectedAddressId ?? ALL_LOCATIONS_ID;
    const restroId = scope === ALL_LOCATIONS_ID ? undefined : scope;
    return { scope, restroId };
};

/**
 * The always-open counts stream (user decision: opened in DashboardLayout, on every dashboard page),
 * feeding the sidebar's Orders badge and the Orders tab badges.
 */
export const useOrderCountsStream = () => {
    const { scope, restroId } = useSelectedOutlet();
    const { user } = useAuth();
    const setCounts = useOrderStore(state => state.setCounts);
    // Brand-scoped API: an account still under review has no brandId and would get 403.
    const enabled = Boolean(user?.brandId);

    useEffect(() => {
        if (!enabled) return;
        return openSse(orderCountsStreamPath(restroId), {
            onEvent: (event, data) => {
                if (event === 'orders.counts') {
                    setCounts(scope, JSON.parse(data) as OrderCounts);
                }
            },
        });
    }, [enabled, scope, restroId, setCounts]);
};

/** Sidebar badge: orders waiting to be accepted for the selected outlet (server count). */
export const usePendingOrders = () => {
    const { scope } = useSelectedOutlet();
    return useOrderStore(
        useShallow(state => {
            const pendingCount = state.countsScope === scope ? state.counts.newOrders : 0;
            return { hasPendingOrders: pendingCount > 0, pendingCount };
        })
    );
};

export type OrderTab = 'New' | 'Preparing' | 'Ready' | 'Completed';

const inGroup = (group: readonly string[], status: string) => group.includes(status);

/**
 * The Orders page: opens the full order stream for the selected outlet while mounted (snapshot of the
 * active orders, then one event per change), loads the Completed tab from the API, and wraps the kitchen
 * actions with an error toast. Tab badges for New / Preparing / Ready come from the counts stream (the
 * same numbers as the sidebar); Completed shows the loaded list's size.
 */
export const useLiveOrders = () => {
    const { t } = useTranslation();
    const { scope, restroId } = useSelectedOutlet();
    const { user } = useAuth();
    const enabled = Boolean(user?.brandId);
    const [activeTab, setActiveTab] = useState<OrderTab>('New');

    const store = useOrderStore(useShallow(state => ({
        storeScope: state.scope,
        orders: state.orders,
        completed: state.completed,
        counts: state.counts,
        countsScope: state.countsScope,
        streamStatus: state.streamStatus,
    })));
    const setSnapshot = useOrderStore(state => state.setSnapshot);
    const upsert = useOrderStore(state => state.upsert);
    const setStreamStatus = useOrderStore(state => state.setStreamStatus);
    // Bumped by reconnect(): closes the stream and opens a new one (the banner's "Reconnect" button).
    const [connection, setConnection] = useState(0);
    // Bumped when an order finishes on the stream, so the Completed tab reloads from the API.
    const [finishedTick, setFinishedTick] = useState(0);
    const loadCompleted = useOrderStore(state => state.loadCompleted);

    useEffect(() => {
        if (!enabled) return;
        // Clear the previous outlet's orders right away instead of showing them until the snapshot lands.
        setSnapshot(scope, []);
        const close = openSse(orderStreamPath(restroId), {
            onEvent: (event, data) => {
                if (event === 'orders.snapshot') {
                    setSnapshot(scope, (JSON.parse(data) as RestroOrderDto[]).map(toOrder));
                } else if (event === 'order.upserted') {
                    const order = toOrder(JSON.parse(data) as RestroOrderDto);
                    upsert(order);
                    if (inGroup(ORDER_STATUS_GROUPS.Completed, order.status)) {
                        setFinishedTick(n => n + 1);
                    }
                }
            },
            onStatus: setStreamStatus,
        });
        return () => close();
    }, [enabled, scope, restroId, connection, setSnapshot, upsert, setStreamStatus]);

    // Completed comes from the API, not the stream (user decision 2026-11-16).
    useEffect(() => {
        if (enabled && activeTab === 'Completed') {
            loadCompleted(scope, restroId).catch(() => toast.error(t('dashboard.orders.loadFailed')));
        }
    }, [enabled, activeTab, scope, restroId, finishedTick, loadCompleted, t]);

    const reconnect = useCallback(() => setConnection(n => n + 1), []);

    const liveOrders = useMemo(
        () => (store.storeScope === scope ? Object.values(store.orders) : []),
        [store.storeScope, store.orders, scope],
    );

    const filteredOrders = useMemo(() => {
        if (activeTab === 'Completed') {
            return store.completed;
        }
        const group = ORDER_STATUS_GROUPS[activeTab] as readonly string[];
        return liveOrders.filter(o => inGroup(group, o.status));
    }, [activeTab, liveOrders, store.completed]);

    const counts = useMemo(() => {
        const server = store.countsScope === scope ? store.counts : null;
        const live = (group: readonly string[]) => liveOrders.filter(o => inGroup(group, o.status)).length;
        return {
            New: server ? server.newOrders : live(ORDER_STATUS_GROUPS.New),
            Preparing: server ? server.preparing : live(ORDER_STATUS_GROUPS.Preparing),
            Ready: server ? server.ready : live(ORDER_STATUS_GROUPS.Ready),
            Completed: activeTab === 'Completed' ? filteredOrders.length : 0,
        };
    }, [store.countsScope, store.counts, scope, liveOrders, activeTab, filteredOrders.length]);

    /** Runs an action; on failure shows the server's reason (e.g. "time to accept has passed") and rethrows. */
    const withToast = useCallback(<A extends unknown[]>(action: (...args: A) => Promise<void>) =>
        async (...args: A) => {
            try {
                await action(...args);
            } catch (error: any) {
                toast.error(error?.response?.data?.message || t('dashboard.orders.actionFailed'));
                throw error;
            }
        }, [t]);

    const acceptOrder = useOrderStore(state => state.acceptOrder);
    const rejectOrder = useOrderStore(state => state.rejectOrder);
    const markReady = useOrderStore(state => state.markReady);
    const cancelOrder = useOrderStore(state => state.cancelOrder);
    const extendTime = useOrderStore(state => state.extendTime);

    const actions = useMemo(() => ({
        acceptOrder: withToast(acceptOrder),
        rejectOrder: withToast(rejectOrder),
        markReady: withToast(markReady),
        cancelOrder: withToast(cancelOrder),
        extendTime: withToast(extendTime),
    }), [withToast, acceptOrder, rejectOrder, markReady, cancelOrder, extendTime]);

    return {
        activeTab,
        setActiveTab,
        orders: filteredOrders,
        counts,
        actions,
        streamStatus: store.streamStatus as StreamStatus,
        reconnect,
    };
};
