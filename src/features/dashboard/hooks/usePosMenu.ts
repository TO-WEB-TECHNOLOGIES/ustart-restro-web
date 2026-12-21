import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { ALL_LOCATIONS_ID } from '@/types/storeTypes';
import { useRestaurantStore } from '../store/useRestaurantStore';
import { POS_MENU_KEY, fetchPosMenuStatus, type PosMenuSyncInfo } from '../api/posMenuApi';

/**
 * 2026-12-12 (backend ARCHITECTURE_REVIEW M56): whether the menu is managed by the brand's POS, for the outlet
 * picked in the header (outlet users: their own). Shared by every menu component through the query cache, so
 * the status is fetched once. Logout drops the key (AuthContext).
 * 2026-12-18 (review RW-5/RW-6): menus are push-only, so an outlet can wait days for its first menu (UStart must
 * first map it to the POS). Polling is therefore fast only while a push is being applied (SYNCING), slow while
 * the outlet has never synced, and off once synced. TanStack pauses the interval while the tab is hidden
 * (refetchIntervalInBackground defaults to false), so only a visible page polls.
 */
const SYNCING_POLL_MS = 5_000;
const NOT_SYNCED_POLL_MS = 60_000;

/** The outlet the menu shows: the token's outlet, else the header pick; undefined = brand level. */
export const usePosMenuOutletId = (): string | undefined => {
    const { user } = useAuth();
    const selected = useRestaurantStore((state) => state.selectedAddressId);
    if (user?.restroId) return user.restroId;
    return selected && selected !== ALL_LOCATIONS_ID ? selected : undefined;
};

/**
 * 2026-12-18 (review RW-4/RW-5): one status → state mapping, used by the sync line and the empty menu body alike.
 * Unknown values (and null: no POS mapping yet) mean "not synced", per pos-menu.md.
 */
export type PosSyncState = 'syncing' | 'failed' | 'synced' | 'notSynced';
const FAILED_STATUSES = ['FAILED', 'QUARANTINED', 'NOT_CONFIGURED', 'DISABLED'];

export const posSyncState = (info: PosMenuSyncInfo | undefined): PosSyncState => {
    const status = info?.menuSyncStatus ?? '';
    if (status === 'SYNCING') return 'syncing';
    if (FAILED_STATUSES.includes(status)) return 'failed';
    return info?.lastMenuSyncAt ? 'synced' : 'notSynced';
};

export const usePosMenu = (enabled = true) => {
    const restroId = usePosMenuOutletId();
    const query = useQuery({
        queryKey: [POS_MENU_KEY, restroId ?? 'brand'],
        queryFn: () => fetchPosMenuStatus(restroId),
        enabled,
        staleTime: 30_000,
        refetchInterval: (q) => {
            const d = q.state.data;
            if (d?.menuSyncStatus === 'SYNCING') return SYNCING_POLL_MS;
            // Never synced yet: a slow poll notices the first menu without a reload; stops once it lands.
            const neverSynced = !!d?.menuManagedBy && !!restroId && !d.lastMenuSyncAt;
            return neverSynced ? NOT_SYNCED_POLL_MS : false;
        },
    });
    const info = query.data;
    const posManaged = Boolean(info?.menuManagedBy);
    // 2026-12-13 (D1): an outlet whose POS menu has never synced has no menu yet (customers don't see it either).
    const neverSynced = posManaged && !!restroId && !info?.lastMenuSyncAt;
    const syncState = posSyncState(info);
    return {
        restroId,
        info,
        isLoading: query.isLoading,
        /**
         * 2026-12-18 (review RW-7): the status has loaded. Until then nobody knows whether the menu is POS-managed,
         * so edit controls stay closed (fail closed) instead of showing for a moment and then 403-ing.
         */
        statusKnown: query.isSuccess,
        /** 2026-12-18 (review RW-7): the status call failed and nothing is cached - callers keep the gate closed. */
        statusError: query.isError && !query.data,
        refetch: query.refetch,
        isFetching: query.isFetching,
        syncState,
        /** True when the POS manages the menu: no edit, add, delete, stock or review controls. */
        posManaged,
        /**
         * Never synced and a push is being applied: show the menu loader in place of an empty list.
         * 2026-12-18 (review RW-5): only while SYNCING - a null / NEW / unknown status is a "not synced yet" state,
         * not an endless loader.
         */
        awaitingFirstSync: neverSynced && syncState === 'syncing',
        /** Never synced and the last try failed. */
        firstSyncFailed: neverSynced && syncState === 'failed',
        /** 2026-12-18 (review RW-5): never synced and nothing is happening yet (no mapping / no push so far). */
        firstSyncPending: neverSynced && syncState === 'notSynced',
    };
};

/**
 * Edit rights in the menu editor: brand-level users on a menu the partner manages. Outlet managers only change
 * availability (2026-12-05); nobody edits a POS-managed menu (2026-12-12).
 * 2026-12-18 (review RW-7): and nobody edits before the POS status is known (loading or failed).
 */
export const useMenuCanEdit = () => {
    const { user } = useAuth();
    const { posManaged, statusKnown } = usePosMenu();
    return { canEdit: statusKnown && !user?.restroId && !posManaged, posManaged };
};
