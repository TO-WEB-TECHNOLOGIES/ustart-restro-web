export * from '../../../types/dashboardTypes';
import { dashboardApi } from './dashboardApi';
import { restaurantApi } from './restaurantApi';

// 2026-11-16: orders moved to the real API (./ordersApi.ts, live streams); no longer part of this mock bundle.
export const mockDashboardService = {
    ...dashboardApi,
    ...restaurantApi
};
