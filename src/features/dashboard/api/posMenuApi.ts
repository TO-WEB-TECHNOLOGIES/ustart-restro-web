import { api } from '@/api/axios';

/**
 * 2026-12-12 (backend ARCHITECTURE_REVIEW M56): menu sync with the brand's POS (Petpooja first). When
 * menuManagedBy is set, the menu comes from the POS: the partner sees it view-only, with a sync line.
 * All fields null = the partner manages the menu. Contract: backend docs/integration-docs/pos-menu.md.
 * 2026-12-18 (review RW-3, user decision 8): menus are push-only - a menu arrives only when the outlet presses
 * the menu push button in its POS portal. The partner "Refresh" (POST .../refresh, now deprecated and a no-op)
 * is gone; the Sync dialog just re-reads GET .../status.
 */
/** TanStack Query key of the sync status (here, not in the hook, so AuthContext can import it without a cycle). */
export const POS_MENU_KEY = 'posMenuStatus';

export type PosMenuSyncStatus =
    | 'SYNCING'
    | 'OK'
    | 'FAILED'
    | 'QUARANTINED'
    | 'NOT_CONFIGURED'
    | 'NEW'
    | 'DISABLED';

export interface PosMenuSyncInfo {
    menuManagedBy: string | null;
    lastMenuSyncAt: string | null;
    menuSyncStatus: PosMenuSyncStatus | null;
}

/** restroId omitted (brand user, "All Locations") = brand level: only menuManagedBy is filled. */
export const fetchPosMenuStatus = async (restroId?: string): Promise<PosMenuSyncInfo> => {
    const { data } = await api.get<PosMenuSyncInfo>('/api/v1/restro/pos/menu/status', {
        params: restroId ? { restroId } : {},
    });
    return data;
};
