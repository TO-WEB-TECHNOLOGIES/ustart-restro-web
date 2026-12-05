import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import {
    mockDashboardService,
    type Order,
    type OutletStatus
} from '../api/mockDashboard';
import { useRestaurantStore } from '../store/useRestaurantStore';
import { DASHBOARD_STATS_KEY, ordersApi } from '../api/ordersApi';
import { useSelectedOutlet } from './useOrdersData';

export type { Order, OutletStatus };

// 2026-11-12: useOutletStatus (mock open/closed) removed; the header and home card read the real
// status through hooks/useOutletStatus.ts.

/**
 * 2026-12-05 (user request): the home page's stat cards from GET /api/v1/restro/orders/stats (today's completed
 * orders, their value and average, and the rating) for the outlet chosen in the header, or all outlets. Was a
 * mock service with made-up figures. Refreshed every minute while the page is open, since today's figures move as
 * orders complete. Brand-scoped: an account still under review has no brand and would get 403, so it waits.
 */
export const useStats = () => {
    const { user } = useAuth();
    const { scope, restroId } = useSelectedOutlet();
    const query = useQuery({
        queryKey: [DASHBOARD_STATS_KEY, scope],
        queryFn: () => ordersApi.stats(restroId),
        enabled: Boolean(user?.brandId),
        refetchInterval: 60_000,
    });
    return { stats: query.data, isLoading: query.isLoading, isError: query.isError };
};


export const useRestaurantDetails = () => {
    const { setRestaurantName, setAddresses } = useRestaurantStore();
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        const fetchDetails = async () => {
            try {
                const data = await mockDashboardService.getRestaurantDetails();
                setRestaurantName(data.name);
                setAddresses(data.addresses);
            } catch (err) {
                console.error("Failed to fetch restaurant details", err);
            } finally {
                setIsLoading(false);
            }
        };
        fetchDetails();
    }, []);
    return { isLoading };
};

export const useAddressSearch = () => {
    const [query, setQuery] = useState('');
    const [page, setPage] = useState(1);
    const [results, setResults] = useState<{ id: string; label: string; address: string }[]>([]);
    const [totalPages, setTotalPages] = useState(0);
    const [isLoading, setIsLoading] = useState(false);

    useEffect(() => {
        const fetchAddresses = async () => {
            setIsLoading(true);
            try {
                const data = await mockDashboardService.searchAddresses(query, page, 5);
                setResults(data.addresses);
                setTotalPages(data.totalPages);
            } catch (err) {
                console.error("Failed to search addresses", err);
            } finally {
                setIsLoading(false);
            }
        };

        // Debounce search
        const timer = setTimeout(() => {
            fetchAddresses();
        }, query ? 300 : 0);

        return () => clearTimeout(timer);
    }, [query, page]);

    return {
        query,
        setQuery,
        page,
        setPage,
        results,
        totalPages,
        isLoading
    };
};




