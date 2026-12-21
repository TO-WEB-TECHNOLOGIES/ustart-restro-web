import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { MenuTabs } from "../../components/MenuEditor/MenuTabs";
import { CategorySidebar } from "../../components/MenuEditor/CategorySidebar";
import { MenuItemList } from "../../components/MenuEditor/MenuItemList";
import { ReviewChanges } from "../../components/MenuEditor/ReviewChanges";
import { useMenu } from "../../hooks/useMenu";
import { useMenuStore } from "../../store/useMenuStore";
import { usePosMenu } from "../../hooks/usePosMenu";
import { useRestaurantStore } from "../../store/useRestaurantStore";
import { Loader2, PanelLeftOpen, PanelLeftClose, Menu } from "lucide-react";
import { Button } from "@/components/ui/button";

import { AddItemPage } from "../../components/MenuEditor/AddItemPage";

/**
 * MenuEditor component provides the interface for managing a restaurant's menu.
 */
export const MenuEditor = () => {
    const { t } = useTranslation();
    const location = useLocation();
    const { fetchCategories, isCategoriesLoading, categories, isSubmitting } = useMenu();
    const [isSidebarOpen, setIsSidebarOpen] = useState(true);

    // 2026-12-05 (user request): outlet managers (token with restroId) only change availability, which the Stock
    // tab saves directly - the other tabs (edit, taxes, charges, add, review) send them to Stock.
    const { user } = useAuth();
    const isOutletManager = Boolean(user?.restroId);
    const isReviewPage = location.pathname.endsWith('/review');
    const isAddPage = location.pathname.endsWith('/new');

    /**
     * Fetch menu categories on component mount.
     */
    useEffect(() => {
        fetchCategories();
    }, [fetchCategories]);

    // 2026-11-11: price and availability are per outlet, so the loaded dishes follow the header's
    // outlet picker. Runs on mount too: categories stay in memory between visits, and the outlet
    // may have been switched on another page in the meantime.
    const selectedAddressId = useRestaurantStore((state) => state.selectedAddressId);
    const reloadItemsForOutlet = useMenuStore((state) => state.reloadItemsForOutlet);
    // 2026-12-12 (M56): a POS-managed brand has one menu per outlet, so its categories follow the outlet too.
    // 2026-12-13 (D1): and they reload when a sync lands (lastMenuSyncAt changes) - e.g. the outlet's first menu.
    const {
        posManaged, restroId: posOutletId, info: posInfo, awaitingFirstSync, firstSyncFailed, firstSyncPending,
        statusKnown: posStatusKnown, statusError: posStatusError, refetch: refetchPosStatus,
    } = usePosMenu();
    const lastMenuSyncAt = posInfo?.lastMenuSyncAt;
    useEffect(() => {
        reloadItemsForOutlet();
        if (posManaged) fetchCategories(true);
    }, [selectedAddressId, reloadItemsForOutlet, posManaged, fetchCategories, lastMenuSyncAt]);

    // 2026-12-18 (review RW-11): unsaved partner edits kept in sessionStorage from before the brand became
    // POS-managed would be overlaid on the POS menu, with no way to see or revert them (review/revert are hidden).
    // Drop them once the menu is known to be POS-managed.
    const isDirty = useMenuStore((state) => state.isDirty);
    const revertChanges = useMenuStore((state) => state.revertChanges);
    useEffect(() => {
        if (posManaged && isDirty) revertChanges();
    }, [posManaged, isDirty, revertChanges]);

    // 2026-12-18 (review RW-7): fail closed - until the POS status is known nobody can tell whether the menu is
    // view-only, so no tabs, editor or redirect to Stock yet (those showed live controls that then 403'd). On an
    // error the editor stays closed with a retry.
    if (!posStatusKnown) {
        return (
            <div className="flex flex-col items-center justify-center h-[calc(100vh-64px)] gap-4 bg-slate-50 dark:bg-slate-950">
                {posStatusError ? (
                    <>
                        <p className="text-sm font-medium text-red-500 dark:text-red-400">{t('dashboard.statusError')}</p>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => void refetchPosStatus()}
                            className="rounded-xl dark:bg-slate-900 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                            {t('dashboard.outletInfo.retry')}
                        </Button>
                    </>
                ) : (
                    <>
                        <Loader2 className="w-10 h-10 animate-spin text-[var(--color-primary-blue)]" />
                        <p className="text-slate-500 dark:text-slate-400 font-bold">{t('dashboard.menuEditor.loadingMenu')}</p>
                    </>
                )}
            </div>
        );
    }

    // 2026-12-12 (M56): view-only - only the menu tab; stock, taxes, charges, add and review are the POS's.
    if (posManaged && !location.pathname.endsWith('/edit')) {
        return <Navigate to="../edit" replace />;
    }

    if (!posManaged && isOutletManager && !location.pathname.endsWith('/stock')) {
        return <Navigate to="../stock" replace />;
    }

    // A brand user on "All Locations": a POS menu exists only per outlet.
    if (posManaged && !posOutletId) {
        return (
            <div className="flex flex-col h-full bg-slate-50 dark:bg-slate-950">
                <MenuTabs />
                <div className="flex flex-1 items-center justify-center">
                    <p className="text-slate-500 dark:text-slate-400 font-bold">{t('dashboard.menuEditor.pos.selectOutlet')}</p>
                </div>
            </div>
        );
    }

    // 2026-12-13 (D1): an outlet whose POS menu never synced has no menu yet.
    // 2026-12-18 (review RW-4/RW-5): the body follows the same state as the sync line - the menu loader only while a
    // push is being applied (SYNCING); "Sync failed" for every failed status; "Not synced yet" (no spinner) while
    // nothing has arrived, e.g. before UStart maps the outlet - that used to be an endless loader. The sync line's
    // Sync button tells the partner what to do.
    if (posManaged && (awaitingFirstSync || firstSyncFailed || firstSyncPending)) {
        return (
            <div className="flex flex-col h-full bg-slate-50 dark:bg-slate-950">
                <MenuTabs />
                <div className="flex flex-1 flex-col items-center justify-center">
                    {awaitingFirstSync && (
                        <Loader2 className="w-10 h-10 animate-spin text-[var(--color-primary-blue)] mb-4" />
                    )}
                    <p className={`font-bold ${firstSyncFailed ? 'text-red-500 dark:text-red-400' : 'text-slate-500 dark:text-slate-400'}`}>
                        {awaitingFirstSync
                            ? t('dashboard.menuEditor.loadingMenu')
                            : firstSyncFailed
                                ? t('dashboard.menuEditor.pos.failed')
                                : t('dashboard.menuEditor.pos.notSynced')}
                    </p>
                    {/* 2026-12-19 (user decision U4): tell the partner why customers can't see this outlet yet.
                        firstSyncPending = outlet view + posSyncState 'notSynced' (never synced). */}
                    {firstSyncPending && (
                        <p className="mt-2 max-w-sm text-center text-sm text-slate-500 dark:text-slate-400">
                            {t('dashboard.menuEditor.pos.hiddenUntilSync')}
                        </p>
                    )}
                </div>
            </div>
        );
    }

    if (isCategoriesLoading && categories.length === 0) {
        return (
            <div className="flex flex-col items-center justify-center h-[calc(100vh-64px)] bg-slate-50 dark:bg-slate-950">
                <Loader2 className="w-10 h-10 animate-spin text-[var(--color-primary-blue)] mb-4" />
                <p className="text-slate-500 font-bold">{t('dashboard.menuEditor.loadingMenu')}</p>
            </div>
        );
    }

    return (
        <div className="flex flex-col h-full bg-slate-50 dark:bg-slate-950 relative overflow-hidden">
            {/* Full Screen Loader Overlay Logic */}
            {isSubmitting && (
                <div className="absolute inset-0 z-60 bg-white/50 dark:bg-slate-950/50 backdrop-blur-sm flex flex-col items-center justify-center">
                    <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl shadow-2xl flex flex-col items-center gap-4 border border-slate-100 dark:border-slate-800">
                        <Loader2 className="w-10 h-10 animate-spin text-[var(--color-primary-blue)]" />
                        <div className="flex flex-col items-center">
                            <h3 className="text-lg font-black text-slate-900 dark:text-white">
                                {t('dashboard.menuEditor.submittingChanges')}
                            </h3>
                            <p className="text-sm text-slate-500 dark:text-slate-400">
                                {t('dashboard.menuEditor.submittingDesc')}
                            </p>
                        </div>
                    </div>
                </div>
            )}

            {/* Mobile Sidebar Toggle - Only visible on small screens and NOT on review page */}
            {!isReviewPage && (
                <button
                    onClick={() => setIsSidebarOpen(true)}
                    className={`md:hidden fixed bottom-6 right-6 z-50 p-4 bg-[var(--color-primary-blue)] text-white rounded-full shadow-lg transition-transform active:scale-90 ${isSidebarOpen ? 'scale-0' : 'scale-100'}`}
                >
                    <Menu className="w-6 h-6" />
                </button>
            )}

            {/* Top Navigation and Submit Actions.
                2026-12-05 (user request): hidden on the add-item page (/menu/new), which has its own actions. */}
            {!isAddPage && <MenuTabs />}

            <div className="flex flex-1 overflow-hidden relative">
                {/* 
                    Category Sidebar 
                    - Desktop: Collapsible side panel
                    - Mobile: Full-screen overlay or slide-in
                    - HIDDEN on Review Page
                */}
                {!isReviewPage && (
                    <div
                        className={`
                            fixed md:relative inset-y-0 left-0 z-40 md:z-40
                            transition-all duration-300 ease-in-out transform
                            ${isSidebarOpen ? 'translate-x-0 w-72' : '-translate-x-full md:translate-x-0 md:w-0'}
                            bg-white dark:bg-slate-900 shadow-xl md:shadow-none
                        `}
                    >
                        <CategorySidebar
                            onClose={() => setIsSidebarOpen(false)}
                            isCollapsed={!isSidebarOpen}
                        />

                        {/* Desktop Toggle Button */}
                        <button
                            onClick={() => setIsSidebarOpen(!isSidebarOpen)}
                            className="hidden md:flex absolute -right-4 top-1/2 -translate-y-1/2 z-50 p-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-full shadow-md text-slate-400 hover:text-[var(--color-primary-blue)] transition-all transform hover:scale-105 active:scale-95"
                        >
                            {isSidebarOpen ? <PanelLeftClose className="w-5 h-5" /> : <PanelLeftOpen className="w-5 h-5" />}
                        </button>
                    </div>
                )}

                {/* Mobile Overlay Backdrop */}
                {!isReviewPage && isSidebarOpen && (
                    <div
                        className="fixed inset-0 bg-black/20 backdrop-blur-sm z-30 md:hidden animate-in fade-in duration-200"
                        onClick={() => setIsSidebarOpen(false)}
                    />
                )}

                {/* Main Content Area */}
                <div className="flex-1 flex flex-col min-w-0 h-full">
                    {isReviewPage ? (
                        <ReviewChanges />
                    ) : isAddPage ? (
                        <AddItemPage />
                    ) : (
                        <MenuItemList onOpenSidebar={() => setIsSidebarOpen(true)} />
                    )}
                </div>
            </div>
        </div>
    );
};
