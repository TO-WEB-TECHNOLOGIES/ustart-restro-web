import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ALL_LOCATIONS_ID } from '@/types/storeTypes';
import { useRestaurantStore } from '../store/useRestaurantStore';
import { ORDER_STATUS_GROUPS, useOrderStore } from '../store/useOrderStore';
import { useSelectedOutlet, type OrderTab } from './useOrdersData';

/** How long the highlight stays on the opened order. */
const HIGHLIGHT_MS = 4000;
/** The stream says "live" before its snapshot arrives; an order still missing after this is treated as finished. */
const NOT_LIVE_AFTER_MS = 2000;

/**
 * 2026-12-03 (user request: a notification opens its order). The Orders page is opened as
 * /dashboard/orders?orderId=…&restroId=… from a system notification, the bell's list or a toast. This:
 * 1. switches the header outlet to the order's outlet when a different single outlet is selected
 *    (with "All locations" the order is already in the stream);
 * 2. opens the tab the order is in now (New / Preparing / Ready); an order not in the live stream has
 *    finished or been cancelled, so Completed;
 * 3. scrolls to the order and highlights it for a few seconds, then removes the query so a reload or the
 *    tabs behave normally.
 * Returns the order id to highlight (Orders.tsx adds a ring to that card).
 */
export const useFocusedOrder = (setActiveTab: (tab: OrderTab) => void, shownIds: string[]) => {
    const [params, setParams] = useSearchParams();
    const orderId = params.get('orderId');
    const restroId = params.get('restroId');
    const { scope } = useSelectedOutlet();
    const setSelectedOutlet = useRestaurantStore(state => state.setSelectedAddressId);
    const liveStatus = useOrderStore(state => (orderId && state.scope === scope ? state.orders[orderId]?.status : undefined));
    const streamLive = useOrderStore(state => state.streamStatus === 'live');
    const [highlighted, setHighlighted] = useState<string | null>(null);

    // 1. The order's outlet.
    useEffect(() => {
        if (orderId && restroId && scope !== ALL_LOCATIONS_ID && scope !== restroId) {
            setSelectedOutlet(restroId);
        }
    }, [orderId, restroId, scope, setSelectedOutlet]);

    // 2. The order's tab: from its live status, else Completed once the snapshot had time to arrive.
    useEffect(() => {
        if (!orderId) return;
        if (liveStatus) {
            const tab = (Object.keys(ORDER_STATUS_GROUPS) as OrderTab[])
                .find(t => (ORDER_STATUS_GROUPS[t] as readonly string[]).includes(liveStatus));
            setActiveTab(tab ?? 'Completed');
            return;
        }
        if (!streamLive) return;
        const timer = setTimeout(() => setActiveTab('Completed'), NOT_LIVE_AFTER_MS);
        return () => clearTimeout(timer);
    }, [orderId, liveStatus, streamLive, setActiveTab]);

    // 3. Scroll + highlight once the card is on screen, then drop the query.
    const shown = !!orderId && shownIds.includes(orderId);
    useEffect(() => {
        if (!orderId || !shown) return;
        setHighlighted(orderId);
        document.getElementById(`order-${orderId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        const timer = setTimeout(() => {
            setHighlighted(null);
            setParams(p => {
                p.delete('orderId');
                p.delete('restroId');
                return p;
            }, { replace: true });
        }, HIGHLIGHT_MS);
        return () => clearTimeout(timer);
    }, [orderId, shown, setParams]);

    return highlighted;
};
