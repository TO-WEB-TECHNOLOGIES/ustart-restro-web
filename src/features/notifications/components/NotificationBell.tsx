import { Bell, BellOff, CheckCircle2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useNotificationPermission } from '../hooks/useNotificationPermission';

/**
 * 2026-11-30: the header bell, now a shadcn Popover (was a hand-rolled dropdown with its own outside-click
 * handler, against CLAUDE.local.md §3). Top: notification status, with an Enable button while the browser
 * hasn't been asked - the second place to turn alerts on (user request), still there after the banner's
 * "Not now". Below: the notification list; empty until the notification stream exists (phase 2).
 * The red dot now means "notifications aren't turned on yet" (it used to be always shown, with nothing
 * behind it).
 */
export const NotificationBell = () => {
    const { t } = useTranslation();
    const { permission, enable } = useNotificationPermission();

    return (
        <Popover>
            <PopoverTrigger asChild>
                <button
                    type="button"
                    aria-label={t('dashboard.notifications.title')}
                    className="relative w-9 h-9 md:w-10 md:h-10 flex items-center justify-center rounded-full hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-400 transition-colors"
                >
                    <Bell className="w-5 h-5" />
                    {permission === 'default' && (
                        <span className="absolute top-2.5 right-2.5 w-2 h-2 bg-red-500 rounded-full border border-white dark:border-slate-900" />
                    )}
                </button>
            </PopoverTrigger>
            <PopoverContent
                align="end"
                sideOffset={8}
                className="w-80 rounded-xl border-slate-100 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-xl"
            >
                <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
                    {t('dashboard.notifications.title')}
                </h3>

                <PermissionStatus permission={permission} onEnable={enable} />

                <div className="py-6 flex flex-col items-center justify-center text-center">
                    <div className="w-12 h-12 bg-slate-50 dark:bg-slate-700/50 rounded-full flex items-center justify-center mb-3 text-slate-300 dark:text-slate-500">
                        <Bell className="w-6 h-6" />
                    </div>
                    <p className="text-sm text-slate-500 dark:text-slate-400 font-medium">
                        {t('dashboard.notifications.emptyTitle')}
                    </p>
                    <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">
                        {t('dashboard.notifications.emptyBody')}
                    </p>
                </div>
            </PopoverContent>
        </Popover>
    );
};

/** One status box per browser state; nothing when the browser can't show notifications at all. */
const PermissionStatus = ({ permission, onEnable }: {
    permission: ReturnType<typeof useNotificationPermission>['permission'];
    onEnable: () => void;
}) => {
    const { t } = useTranslation();

    if (permission === 'granted') {
        return (
            <div className="flex items-center gap-2 rounded-lg bg-green-50 dark:bg-green-950/40 px-3 py-2 text-xs font-medium text-green-700 dark:text-green-400">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                {t('dashboard.notifications.statusOn')}
            </div>
        );
    }
    if (permission === 'denied') {
        return (
            <div className="flex items-start gap-2 rounded-lg bg-slate-50 dark:bg-slate-700/50 px-3 py-2 text-xs text-slate-600 dark:text-slate-300">
                <BellOff className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{t('dashboard.notifications.statusBlocked')}</span>
            </div>
        );
    }
    if (permission === 'default') {
        return (
            <div className="rounded-lg bg-orange-50 dark:bg-slate-700/50 px-3 py-2.5">
                <p className="text-xs text-slate-600 dark:text-slate-300">{t('dashboard.notifications.statusOff')}</p>
                <Button
                    size="sm"
                    onClick={onEnable}
                    className="mt-2 w-full bg-secondary-orange hover:bg-secondary-orange/90 dark:bg-brown dark:hover:bg-brown/90 text-white font-bold"
                >
                    {t('dashboard.notifications.enable')}
                </Button>
            </div>
        );
    }
    return null;
};
