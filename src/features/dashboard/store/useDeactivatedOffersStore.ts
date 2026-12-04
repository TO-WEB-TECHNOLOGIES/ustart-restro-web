import { create } from 'zustand';
import { queryClient } from '@/api/queryClient';
import { RESTAURANT_OFFERS_KEY } from '../hooks/useRestaurantOffers';

/**
 * 2026-12-04 (user decision): offers the backend switched off because a deleted dish / category was in them.
 * The delete calls (menuApi.deleteMenuItem / deleteCategory, customizationApi.saveGroupCustomizations) hand the
 * response's `deactivatedOffers` here; DeactivatedOffersDialog (mounted once in DashboardLayout) lists them.
 * Not persisted: it's a one-time notice for the delete that just happened.
 */
export interface DeactivatedOffer {
    offerId: string;
    offerName: string;
    promoCode: string;
    restroId: string;
    restroName: string;
}

interface DeactivatedOffersState {
    offers: DeactivatedOffer[];
    show: (offers: DeactivatedOffer[] | null | undefined) => void;
    close: () => void;
}

export const useDeactivatedOffersStore = create<DeactivatedOffersState>()((set) => ({
    offers: [],
    show: (offers) => {
        if (!offers || offers.length === 0) return;
        set({ offers });
        // My Offers must show them as paused right away, not from a stale cache.
        void queryClient.invalidateQueries({ queryKey: [RESTAURANT_OFFERS_KEY] });
    },
    close: () => set({ offers: [] }),
}));
