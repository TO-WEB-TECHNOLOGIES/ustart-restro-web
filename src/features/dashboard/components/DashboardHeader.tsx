import { Button } from '@/components/ui/button';
import { Plus, Menu } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AddressSelector } from './AddressSelector';
import { ThemeSelector } from '@/components/ui/theme-selector';
import { NotificationBell } from '@/features/notifications/components/NotificationBell';

import { OutletStatus } from './OutletStatus';

interface DashboardHeaderProps {
    user: { name?: string | null };
    onMenuClick?: () => void;
}

export const DashboardHeader = ({ user, onMenuClick }: DashboardHeaderProps) => {
    const location = useLocation();
    const navigate = useNavigate();
    const { t } = useTranslation();
    const isDashboardHome = location.pathname === '/dashboard';

    // Dynamic Title Logic with I18n
    const getPageTitle = (pathname: string) => {
        if (pathname.includes('/menu')) return t('common.titles.menu');
        if (pathname.includes('/orders')) return t('common.titles.orders');
        if (pathname.includes('/dashboard/history')) return t('common.titles.history'); // 2026-12-01
        if (pathname.includes('/reports')) return t('common.titles.reports');
        if (pathname.includes('/settings')) return t('common.titles.settings');
        if (pathname.includes('/dashboard/status')) return t('common.titles.schedule'); // 2026-11-12
        if (pathname.includes('/dashboard/info')) return t('common.titles.outletInfo'); // 2026-11-12
        // 2026-11-12: Offers and Growth had no title here (fell back to "Overview"); their pages no
        // longer repeat it as an in-page heading.
        if (pathname.includes('/dashboard/offers')) return t('common.titles.offers');
        if (pathname.includes('/dashboard/growth')) return t('common.titles.growth');
        return t('common.titles.overview');
    };

    const title = getPageTitle(location.pathname);

    // Time-based greeting
    const getGreeting = () => {
        const hour = new Date().getHours();
        if (hour < 12) return t('common.greeting.morning');
        if (hour < 18) return t('common.greeting.afternoon');
        return t('common.greeting.evening');
    };

    return (
        <header className="h-20 bg-white dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800 sticky top-0 z-40 px-3 md:px-8 flex items-center justify-between transition-colors duration-300">
            <div className="flex items-center gap-2 md:gap-3 min-w-0">
                {/* Mobile Menu Trigger */}
                <Button
                    variant="ghost"
                    size="icon"
                    className="md:hidden text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                    onClick={onMenuClick}
                >
                    <Menu className="w-5 h-5" />
                </Button>

                <div className="min-w-0 flex-1">
                    <h1 className="text-lg md:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight truncate">
                        {title}
                    </h1>
                    <p className="text-slate-500 dark:text-slate-400 text-[10px] md:text-sm mt-0.5 line-clamp-1">
                        {getGreeting()}, <span className="font-semibold text-slate-700 dark:text-slate-300">{user.name || 'Partner'}</span>
                        <span className="hidden md:inline">. {t('common.header.happening')}</span>
                    </p>
                </div>
            </div>

            <div className="flex items-center gap-1.5 md:gap-4 shrink-0 px-1">
                {/* 2026-11-12: the outlet status (and its switch) shows on every page, home included;
                    the home page adds its two quick actions after it. */}
                <div className="hidden lg:flex items-center gap-3">
                    <OutletStatus compact />
                    {isDashboardHome && (
                        <>
                            <Button
                                variant="outline"
                                className="border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 font-medium h-10 dark:hover:text-white"
                                onClick={() => navigate('/dashboard/menu/edit')}
                            >
                                {t('common.header.manageMenu')}
                            </Button>
                            {/* 2026-11-12 (user request): Create Offer had no action; it opens Quick Setup,
                                the fastest way to launch an offer. */}
                            <Button
                                onClick={() => navigate('/dashboard/growth/quick-setup')}
                                className="bg-secondary-orange hover:bg-secondary-orange/90 dark:bg-brown dark:hover:bg-brown/90 text-white font-bold gap-2 h-10 px-5 shadow-sm shadow-orange-100 dark:shadow-none"
                            >
                                <Plus className="w-4 h-4" />
                                {t('common.header.createOffer')}
                            </Button>
                        </>
                    )}
                </div>


                <div className="h-8 w-px bg-slate-200 dark:bg-slate-700 mx-2 hidden md:block" />

                <ThemeSelector />

                {/* 2026-11-30: notification bell (status + Enable button) moved to NotificationBell, a shadcn
                    Popover instead of the hand-rolled dropdown. */}
                <NotificationBell />

                {/* Address Selector - Responsive Width handled inside component */}
                <AddressSelector />
            </div>
        </header>
    );
};

