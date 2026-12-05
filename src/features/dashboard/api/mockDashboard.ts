export * from '../../../types/dashboardTypes';
import { restaurantApi } from './restaurantApi';

// 2026-11-16: orders moved to the real API (./ordersApi.ts, live streams); no longer part of this mock bundle.
// 2026-12-05: stats (mock dashboardApi) moved to the real API too (ordersApi.stats); what's left here is real.
export const mockDashboardService = {
    ...restaurantApi
};
