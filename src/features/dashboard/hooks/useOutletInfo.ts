import { useEffect } from 'react';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { restaurantService } from '@/api/restaurantService';
import { useOnboardingStore } from '@/features/onboarding/store/useOnboardingStore';
import { masterDataService } from '@/features/onboarding/api/masterData';
import {
    outletInfoApi, type BankAccountRequest, type BrandPosUpdate, type BrandUpdate, type CommissionPlans, type CommissionTier,
    type Manager, type ManagerRequest, type OutletBankAccount, type OutletPoc, type People, type PeopleScope,
    type PocRequest,
} from '../api/outletInfoApi';
import { OUTLET_STATUS_KEY } from './useOutletStatus';
import { POS_MENU_KEY } from '../api/posMenuApi';
import { useMenuStore } from '../store/useMenuStore';

/**
 * 2026-11-12: queries for the Outlet Info page. Everything sits under OUTLET_INFO_KEY so logout
 * (AuthContext) can drop it in one call. A save that can change the outlet's status (outlet edit,
 * PRIMARY bank change) also refreshes OUTLET_STATUS_KEY, since the header's live status depends on it.
 */
export const OUTLET_INFO_KEY = 'outletInfo';
const OUTLETS_PAGE_SIZE = 20;

/** The brand's outlets for the card grid (the list endpoint has status and address), paged. */
export const useOutletCards = (enabled: boolean) =>
    useInfiniteQuery({
        queryKey: [OUTLET_INFO_KEY, 'list'],
        enabled,
        queryFn: ({ pageParam }) => restaurantService.getRestaurants(pageParam, OUTLETS_PAGE_SIZE),
        initialPageParam: 0,
        getNextPageParam: (last) => (last.page.number + 1 < last.page.totalPages ? last.page.number + 1 : undefined),
    });

export const useOutletDetail = (restroId: string | undefined) =>
    useQuery({
        queryKey: [OUTLET_INFO_KEY, 'detail', restroId],
        queryFn: () => outletInfoApi.getDetail(restroId!),
        enabled: !!restroId,
        // Presigned image URLs expire; don't keep a stale copy around for long.
        staleTime: 60_000,
    });

// 2026-11-12: `enabled` so BankSection can call the outlet and brand hooks and use one (by scope).
export const useOutletBankAccounts = (restroId: string, enabled = true) =>
    useQuery({ queryKey: [OUTLET_INFO_KEY, 'banks', restroId], queryFn: () => outletInfoApi.getBankAccounts(restroId), enabled });

/** Per brand, so one fetch serves every card; plans change rarely. */
export const useCommissionPlans = () =>
    useQuery({ queryKey: [OUTLET_INFO_KEY, 'commission'], queryFn: outletInfoApi.getCommissionPlans, staleTime: 10 * 60_000 });

/**
 * id → name for the detail page's cuisines. The master list is small (one page of 200 covers it);
 * the form's own picker keeps its search-as-you-type query.
 */
export const useCuisineNames = () =>
    useQuery({
        // Not ['cuisines', ...]: the outlet form's search query uses that prefix (infinite query).
        queryKey: ['cuisineNames'],
        queryFn: async () => {
            const page = await masterDataService.getCuisines({ size: 200 });
            return new Map(page.content.map((c) => [c.cuisineId, c.cuisineName]));
        },
        staleTime: 60 * 60_000,
    });

/** After an outlet create/edit: every Outlet Info query plus the live status. */
export const useRefreshOutletInfo = () => {
    const queryClient = useQueryClient();
    return () => Promise.all([
        queryClient.invalidateQueries({ queryKey: [OUTLET_INFO_KEY] }),
        queryClient.invalidateQueries({ queryKey: [OUTLET_STATUS_KEY] }),
    ]);
};

export const useSaveBankAccount = (restroId: string) => {
    const refresh = useRefreshOutletInfo();
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ({ bankDetailId, request }: { bankDetailId?: string; request: BankAccountRequest }) =>
            bankDetailId
                ? outletInfoApi.updateBankAccount(restroId, bankDetailId, request)
                : outletInfoApi.addBankAccount(restroId, request),
        // 2026-11-12: show the saved account at once, then re-sync. A PRIMARY change also moves the
        // outlet to UPDATE_APPROVAL_PENDING (and drops a shared brand account), so refresh it all.
        onSuccess: (result) => {
            queryClient.setQueryData<OutletBankAccount[]>([OUTLET_INFO_KEY, 'banks', restroId], (list = []) =>
                list.some((a) => a.bankDetailId === result.account.bankDetailId)
                    ? list.map((a) => (a.bankDetailId === result.account.bankDetailId ? result.account : a))
                    : [...list, result.account]);
            return result.sentForApproval
                ? refresh()
                : queryClient.invalidateQueries({ queryKey: [OUTLET_INFO_KEY, 'banks', restroId] });
        },
    });
};

/**
 * The outlet form's manager picker reads the brand's associated users from useOnboardingStore
 * (onboarding's CompleteSetup fills it there). The dashboard add/edit pages load it here the same
 * way - minus the current user - and render the form once it's settled (a failure just leaves the
 * picker empty). Returns true when the form can render. The caller passes its user id (this file
 * can't import AuthContext, which imports OUTLET_INFO_KEY from here).
 */
export const useAssociatedUsersReady = (currentUserId: string | undefined) => {
    const setAssociatedUsers = useOnboardingStore((state) => state.setAssociatedUsers);
    const query = useQuery({
        queryKey: [OUTLET_INFO_KEY, 'associatedUsers'],
        queryFn: () => restaurantService.getAssociatedUsers(),
    });
    useEffect(() => {
        if (query.data) setAssociatedUsers(query.data.filter((u) => u.userId !== currentUserId));
    }, [query.data, setAssociatedUsers, currentUserId]);
    return query.isSuccess || query.isError;
};

/** 2026-11-12: the partner's brand (Brand Details on the All Locations view). */
export const useBrandDetail = (enabled = true) =>
    useQuery({
        queryKey: [OUTLET_INFO_KEY, 'brand'],
        queryFn: outletInfoApi.getBrand,
        enabled,
        staleTime: 60_000, // presigned image URLs expire after 15 minutes
    });

/**
 * 2026-12-18 (user decision 3): the brand's POS go-live state (GET /api/v1/brands → posOnboarding) for onboarding's
 * Complete Setup page. Same cache entry as useBrandDetail; while UStart is setting the brand up
 * (WAITING_FOR_ACTIVATION) it re-reads every minute - only while the tab is visible (TanStack's default) - so the
 * partner moves on by themselves once UStart activates the first outlet. No new query key, so logout clears it.
 */
const POS_ACTIVATION_POLL_MS = 60_000;
export const useBrandPosOnboarding = (enabled: boolean) =>
    useQuery({
        queryKey: [OUTLET_INFO_KEY, 'brand'],
        queryFn: outletInfoApi.getBrand,
        enabled,
        staleTime: 60_000,
        refetchInterval: (q) => (q.state.data?.posOnboarding === 'WAITING_FOR_ACTIVATION' ? POS_ACTIVATION_POLL_MS : false),
        select: (brand) => brand.posOnboarding ?? null,
    });

/**
 * Saves changed brand fields. The response's brand replaces the cache at once (no refetch); outlet
 * status and cards are refreshed because a live brand's edit takes every outlet offline.
 */
export const useSaveBrand = () => {
    const queryClient = useQueryClient();
    const refresh = useRefreshOutletInfo();
    return useMutation({
        mutationFn: (update: BrandUpdate) => outletInfoApi.updateBrand(update),
        onSuccess: (brand) => {
            queryClient.setQueryData([OUTLET_INFO_KEY, 'brand'], brand);
            void refresh();
        },
    });
};

/** 2026-12-12 (Change POS): the brand's POS, for the dialog (brand-level logins). */
export const useBrandPos = (enabled: boolean) =>
    useQuery({ queryKey: [OUTLET_INFO_KEY, 'brandPos'], queryFn: outletInfoApi.getBrandPos, enabled });

/**
 * 2026-12-12 (Change POS): saves the brand's provider. Everything is refreshed:
 * the brand, every outlet's detail (POS fields) and, for a live brand, the statuses.
 * 2026-12-18 (review RW-10): also who manages the menu - the POS status query (it was cached for 30 s, so the menu
 * stayed editable / view-only after a switch) and the persisted menu editor store (categories and unsaved edits of
 * the old owner).
 */
export const useSaveBrandPos = () => {
    const queryClient = useQueryClient();
    const refresh = useRefreshOutletInfo();
    return useMutation({
        mutationFn: (update: BrandPosUpdate) => outletInfoApi.updateBrandPos(update),
        onSuccess: (saved) => {
            queryClient.setQueryData([OUTLET_INFO_KEY, 'brandPos'], saved);
            void refresh();
            void queryClient.invalidateQueries({ queryKey: [POS_MENU_KEY] });
            useMenuStore.getState().reset();
        },
    });
};

/** Percentage plans for the picker; plans change rarely. */
export const usePercentagePlans = (enabled: boolean) =>
    useQuery({
        queryKey: [OUTLET_INFO_KEY, 'plans'],
        queryFn: outletInfoApi.getPercentagePlans,
        enabled,
        staleTime: 10 * 60_000,
    });

/**
 * Assigns a plan to the brand. The cards, outlet pages and Brand Details all read the one
 * commission query, so writing the chosen plan into it updates every view at once.
 */
export const useAssignPlan = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (tier: CommissionTier) => outletInfoApi.assignPlan(tier.tierId),
        onSuccess: (_, tier) => {
            queryClient.setQueryData<CommissionPlans>([OUTLET_INFO_KEY, 'commission'], (plans) => ({
                fixed: plans?.fixed ?? [],
                percentage: { tierId: tier.tierId, tierName: tier.tierName, tier },
            }));
        },
    });
};

/** 2026-11-12: cache key of an outlet's or the brand's people. */
const peopleKey = (scope: PeopleScope) =>
    scope.kind === 'outlet' ? [OUTLET_INFO_KEY, 'people', scope.restroId] : [OUTLET_INFO_KEY, 'people', 'brand'];

/** Managers (dashboard access) and POCs (contact only) of one outlet - its own - or of the brand. */
export const usePeople = (scope: PeopleScope) =>
    useQuery({ queryKey: peopleKey(scope), queryFn: () => outletInfoApi.getPeople(scope) });

/** Puts a saved row into the people list at once (no refetch), then re-syncs in the background. */
const upsertPerson = <T,>(list: T[], saved: T, same: (row: T) => boolean) =>
    list.some(same) ? list.map((row) => (same(row) ? saved : row)) : [...list, saved];

export const useSaveManager = (scope: PeopleScope) => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ({ userId, request }: { userId?: string; request: ManagerRequest }) =>
            outletInfoApi.saveManager(scope, userId, request),
        onSuccess: (saved: Manager) => {
            queryClient.setQueryData<People>(peopleKey(scope), (people) => people && {
                ...people,
                managers: upsertPerson(people.managers, saved, (m) => m.userId === saved.userId),
            });
            void queryClient.invalidateQueries({ queryKey: peopleKey(scope) });
        },
    });
};

/** Outlet POCs (existing endpoints) or brand POCs, into the same people list. */
export const useSavePersonPoc = (scope: PeopleScope) => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ({ pocId, request }: { pocId?: string; request: PocRequest }) =>
            scope.kind === 'outlet'
                ? (pocId ? outletInfoApi.updatePoc(scope.restroId, pocId, request) : outletInfoApi.addPoc(scope.restroId, request))
                : outletInfoApi.saveBrandPoc(pocId, request),
        onSuccess: (saved: OutletPoc) => {
            queryClient.setQueryData<People>(peopleKey(scope), (people) => people && {
                ...people,
                pocs: upsertPerson(people.pocs, saved, (p) => p.pocId === saved.pocId),
            });
            void queryClient.invalidateQueries({ queryKey: peopleKey(scope) });
        },
    });
};

export const useBrandBankAccounts = (enabled = true) =>
    useQuery({ queryKey: [OUTLET_INFO_KEY, 'banks', 'brand'], queryFn: outletInfoApi.getBrandBankAccounts, enabled });

/** Brand account saves; a PRIMARY change sends the brand for approval, so everything is refreshed. */
export const useSaveBrandBankAccount = () => {
    const queryClient = useQueryClient();
    const refresh = useRefreshOutletInfo();
    return useMutation({
        mutationFn: ({ bankDetailId, request }: { bankDetailId?: string; request: BankAccountRequest }) =>
            outletInfoApi.saveBrandBankAccount(bankDetailId, request),
        onSuccess: (result) => {
            queryClient.setQueryData<OutletBankAccount[]>([OUTLET_INFO_KEY, 'banks', 'brand'], (list = []) =>
                upsertPerson(list, result.account, (a) => a.bankDetailId === result.account.bankDetailId));
            return result.sentForApproval
                ? refresh()
                : queryClient.invalidateQueries({ queryKey: [OUTLET_INFO_KEY, 'banks', 'brand'] });
        },
    });
};

/**
 * 2026-11-13: swap a SECONDARY in as the PRIMARY (outlet or brand). Both accounts change and the
 * outlet / brand may now await approval, so the bank list and statuses are refreshed.
 */
export const useMakePrimaryBankAccount = (scope: PeopleScope) => {
    const refresh = useRefreshOutletInfo();
    return useMutation({
        mutationFn: (bankDetailId: string) => outletInfoApi.makePrimaryBankAccount(scope, bankDetailId),
        onSuccess: () => refresh(),
    });
};
