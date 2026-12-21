import { createContext, useContext, useState, type ReactNode, useEffect } from 'react';
import { toast } from 'sonner';
import { api, setAccessToken, refreshAccessToken } from '@/api/axios';
import { decodeToken } from '@/utils/jwt';
import { useOnboardingStore } from '@/features/onboarding/store/useOnboardingStore';
import { useOrderStore } from '@/features/dashboard/store/useOrderStore';
import { useRestaurantStore } from '@/features/dashboard/store/useRestaurantStore';
import { queryClient } from '@/api/queryClient';
import { ADDON_LIBRARY_KEY } from '@/features/dashboard/hooks/useAddonLibrary';
import { RESTAURANT_OFFERS_KEY } from '@/features/dashboard/hooks/useRestaurantOffers';
import { OUTLET_STATUS_KEY } from '@/features/dashboard/hooks/useOutletStatus';
import { POS_MENU_KEY } from '@/features/dashboard/api/posMenuApi';
import { OUTLET_INFO_KEY } from '@/features/dashboard/hooks/useOutletInfo';
import { useMenuStore } from '@/features/dashboard/store/useMenuStore';
import { useNotificationStore } from '@/features/notifications/store/useNotificationStore';
import { resetBackgroundAlerts } from '@/features/notifications/store/backgroundAlerts';
import { useNotificationInbox } from '@/features/notifications/store/useNotificationInbox';
import { clearInboxPushes } from '@/lib/pushInbox';
import { unregisterPushToken } from '@/lib/firebaseMessaging';
import { DASHBOARD_STATS_KEY, ORDER_HISTORY_KEY } from '@/features/dashboard/api/ordersApi';

interface User {
    id: string;
    name: string;
    mobile: string;
    email?: string;
    role: string;
    brandId?: string;
    restroId?: string;
}

interface AuthContextType {
    user: User | null;
    token: string | null;
    isAuthenticated: boolean;
    isInitialized: boolean;
    isOnboardingComplete: boolean;
    status: string | null;
    supportId?: string | null;
    isMultipleRestro: boolean;
    login: (token: string) => void;
    logout: () => void;
    updateStatus: (status: string) => void;
    setIsMultipleRestro: (value: boolean) => void;
    refreshSession: () => Promise<string | null>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

/** 2026-12-04: on tab return / network back, refresh when the access token has less than this left. */
const NEAR_EXPIRY_MS = 2 * 60 * 1000;

export const AuthProvider = ({ children }: { children: ReactNode }) => {
    const [user, setUser] = useState<User | null>(null);
    // In-memory only - never localStorage. The refresh token is now an
    // httpOnly cookie the backend sets; this access token lives only as long
    // as the tab does, and a fresh page load resumes the session via the
    // boot-time refresh effect below rather than reading anything persisted.
    const [token, setToken] = useState<string | null>(null);
    const [isOnboardingComplete, setIsOnboardingComplete] = useState<boolean>(false);
    const [status, setStatus] = useState<string | null>(null);
    const [supportId, setSupportId] = useState<string | null>(null);
    const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
    const [isInitialized, setIsInitialized] = useState<boolean>(false);
    const [isMultipleRestro, setIsMultipleRestro] = useState<boolean>(false);

    const initializeAuth = (authToken: string) => {
        const decoded = decodeToken(authToken);
        if (decoded) {
            // Check for expiration
            const currentTime = Math.floor(Date.now() / 1000);
            if (decoded.exp && decoded.exp < currentTime) {
                logout();
                setIsInitialized(true);
                return;
            }

            setToken(authToken);
            setAccessToken(authToken);

            const userData = decoded.user ? {
                ...decoded.user,
                name: decoded.user.name || 'Guest',
                restroId: decoded.user.restroId || decoded.restroId
            } : null;

            // An onboarding draft (personal info, restaurant info, uploaded doc URLs)
            // belongs to the mobile number that started it. If a different number just
            // logged in on this device, it must not inherit that draft. If it's the same
            // number, leave the store alone so the onboarding forms resume with the saved
            // draft already filled in — this isn't a security concern since it's the same
            // account, only device-sharing between different accounts is.
            const onboarding = useOnboardingStore.getState();
            if (
                !onboarding.isEditing &&
                onboarding.personalInfo.mobile &&
                userData?.mobile &&
                onboarding.personalInfo.mobile !== userData.mobile
            ) {
                onboarding.reset();
            }

            setUser(userData);
            setIsOnboardingComplete(decoded.isOnboardingComplete);
            setStatus(decoded.status);
            setSupportId(decoded.supportId);
            setIsMultipleRestro(decoded.isMultipleRestro || false);
            setIsAuthenticated(true);
        } else {
            // Invalid token
            logout();
        }
        setIsInitialized(true);
    };

    // Boot-time session resume: there's nothing in localStorage to read
    // anymore (access token is in-memory only), so this silently calls
    // POST /auth/refresh - the httpOnly refresh cookie is sent automatically
    // - to pick the session back up after a fresh page load/reload. Failure
    // just means "not logged in", not an error to surface.
    useEffect(() => {
        let cancelled = false;
        refreshAccessToken()
            .then((newToken) => {
                if (!cancelled) initializeAuth(newToken);
            })
            .catch(() => {
                if (!cancelled) setIsInitialized(true);
            });
        return () => {
            cancelled = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Proactive silent refresh. Only falls back to a forced logout if the refresh call itself fails (idle
    // window lapsed, cap hit, or the session was revoked) - see the session-policy table in
    // ustart-backend's docs/internal/authentication.md.
    // 2026-12-04: refreshes at half the token's remaining life (~7.5 min) instead of 60 s before expiry.
    // 60 s was too little slack: a timer delayed by a sleeping laptop or a frozen background tab missed it.
    useEffect(() => {
        if (!token) return;
        const decoded = decodeToken(token);
        if (!decoded?.exp) return;

        const refreshInMs = Math.max((decoded.exp * 1000 - Date.now()) / 2, 0);
        const timeoutId = setTimeout(() => void silentRefresh(), refreshInMs);
        return () => clearTimeout(timeoutId);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [token]);

    // 2026-12-04: timers don't run while the laptop sleeps or Chrome freezes the tab, so also check when
    // the tab is shown again or the network returns, and refresh right away if the token is (nearly)
    // expired - the dashboard recovers on return instead of failing its first API call.
    useEffect(() => {
        if (!token) return;
        const check = () => {
            if (document.visibilityState !== 'visible') return;
            const exp = decodeToken(token)?.exp;
            if (exp && exp * 1000 - Date.now() < NEAR_EXPIRY_MS) void silentRefresh();
        };
        document.addEventListener('visibilitychange', check);
        window.addEventListener('online', check);
        return () => {
            document.removeEventListener('visibilitychange', check);
            window.removeEventListener('online', check);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [token]);

    /** Refreshes the access token; a failed refresh means the session is over. */
    const silentRefresh = async () => {
        try {
            const newToken = await refreshAccessToken();
            initializeAuth(newToken);
        } catch {
            // Unlike a manual logout, this happens without the user asking for
            // it — tell them why they were signed out instead of silently
            // bouncing them to the landing page.
            toast.error('Your session has expired. Please log in again.');
            logout();
        }
    };

    const login = (newToken: string) => {
        initializeAuth(newToken);
    };

    // 2026-10-19: on-demand token refresh for when server-side state that the JWT claims
    // depend on has just changed - e.g. admin approval (the token issued while
    // APPROVAL_PENDING carries no brandId/restroId, so brand-scoped APIs reject it), or the
    // brand switching single <-> multiple restaurants (the isMultipleRestro claim). Note that
    // restroId encodes access level, not single/multi: it's present only for outlet-level
    // users; brand owners never get it. The backend rebuilds claims from the DB on refresh, so this
    // is all it takes; reuses the same refreshAccessToken + initializeAuth path as boot.
    // Resolves to the refreshed token's `status` claim so callers can act on what the backend
    // actually authorizes, rather than on a status read from another endpoint.
    const refreshSession = async (): Promise<string | null> => {
        const newToken = await refreshAccessToken();
        initializeAuth(newToken);
        return decodeToken(newToken)?.status ?? null;
    };

    const logout = () => {
        // Best-effort server-side revocation - only ends this session, other
        // concurrent sessions for the same account are untouched. Attach the
        // Authorization header explicitly (rather than relying on the request
        // interceptor's timing) since the in-memory token is cleared in this
        // same synchronous call, right below.
        if (token) {
            api.post('/api/v1/auth/logout', undefined, {
                headers: { Authorization: `Bearer ${token}` },
            }).catch(() => {
                // Network/server failure shouldn't block local cleanup below.
            });
        }

        // 2026-12-01: stop this user's order pushes on this browser (before the token below is cleared).
        void unregisterPushToken(token);

        setToken(null);
        setUser(null);
        setIsOnboardingComplete(false);
        setStatus(null);
        setSupportId(null);
        setIsAuthenticated(false);
        setAccessToken(null);

        // Every one of these stores holds data scoped to whoever was just logged in.
        // Without this, the next login on this device/browser (possibly a different
        // account) would inherit the previous session's restaurant, orders, addons, and
        // menu edits. This is the single logout path (DashboardLayout/OnboardingLayout
        // just call this) so there's exactly one place that has to get this right.
        // The onboarding store is intentionally NOT reset here — an in-progress signup
        // must survive a logout/login from the same number; see the mismatch check in
        // initializeAuth above for when it actually gets cleared.
        useOrderStore.getState().reset();
        useRestaurantStore.getState().reset();
        // 2026-10-27: the old add-on editor's store is deleted (replaced by the add-on library),
        // but browsers may still hold its persisted drafts - drop them here too.
        localStorage.removeItem('ustart-addon-storage');
        useMenuStore.getState().reset();
        // 2026-11-30: the banner's "Not now" (in memory only since 2026-12-01) - the next login sees the prompt.
        useNotificationStore.getState().reset();
        // 2026-12-01 (user request): the closed-dashboard steps modal's "closed this session" flag too.
        resetBackgroundAlerts();
        // 2026-12-03: the bell's notification list (localStorage) and anything the service worker saved
        // for it - a shared computer's next account must not see this outlet's orders.
        useNotificationInbox.getState().reset();
        void clearInboxPushes();
        // 2026-10-27: the add-on library page keeps its reads in TanStack Query, not a store.
        queryClient.removeQueries({ queryKey: [ADDON_LIBRARY_KEY] });
        // 2026-12-01: order history pages hold customer names.
        queryClient.removeQueries({ queryKey: [ORDER_HISTORY_KEY] });
        // 2026-12-05: the dashboard's revenue / orders / rating cards are one brand's figures too.
        queryClient.removeQueries({ queryKey: [DASHBOARD_STATS_KEY] });
        // 2026-11-02: growth screens' templates/bundles (one brand's view) must not leak to the next login.
        queryClient.removeQueries({ queryKey: [RESTAURANT_OFFERS_KEY] });
        // 2026-11-12: outlet status / holidays / hours are one brand's data too.
        queryClient.removeQueries({ queryKey: [OUTLET_STATUS_KEY] });
        // 2026-12-12: POS menu sync status (usePosMenu) - another account's brand must not look POS-managed.
        queryClient.removeQueries({ queryKey: [POS_MENU_KEY] });
        // 2026-11-12: Outlet Info (details, contacts, masked bank accounts, commission plan) too.
        queryClient.removeQueries({ queryKey: [OUTLET_INFO_KEY] });
        // 2026-12-18 (review RW-17): the add-outlet form's "Same as brand" preview (the brand's onboarding data,
        // incl. its PAN) - the next account on this browser must not see it. The POS onboarding state
        // (posOnboarding) and merchant ID saves live under OUTLET_INFO_KEY above, so they need nothing new.
        queryClient.removeQueries({ queryKey: ['brandOnboardingData'] });

        Object.keys(sessionStorage).forEach((key) => {
            if (key.startsWith('draft_settings_')) {
                sessionStorage.removeItem(key);
            }
        });
    };

    return (
        <AuthContext.Provider value={{
            user,
            token,
            isAuthenticated,
            isInitialized,
            isOnboardingComplete,
            status,
            supportId,
            isMultipleRestro,
            login,
            logout,
            updateStatus: setStatus,
            setIsMultipleRestro,
            refreshSession,
        }}>
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (context === undefined) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
};
