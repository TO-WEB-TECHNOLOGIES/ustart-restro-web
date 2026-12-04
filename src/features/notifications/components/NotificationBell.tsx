import { useState } from 'react';
import { Bell, BellOff, CheckCircle2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useAuth } from '@/context/AuthContext';
import { useNotificationPermission } from '../hooks/useNotificationPermission';
import { backgroundAlertsDismissed, dismissBackgroundAlerts } from '../store/backgroundAlerts';
import { useNotificationInbox } from '../store/useNotificationInbox';
import { BackgroundAlertsDialog } from './BackgroundAlertsDialog';
import { NotificationList } from './NotificationList';

/**
 * 2026-11-30: the header bell, now a shadcn Popover (was a hand-rolled dropdown with its own outside-click
 * handler, against CLAUDE.local.md §3). Top: notification status, with an Enable button while the browser
 * hasn't been asked - the second place to turn alerts on (user request), always there while notifications
 * aren't allowed, whatever the banner's "Not now". Below: the notification list; empty until the notification stream exists (phase 2).
 * The red dot now means "notifications aren't turned on yet" (it used to be always shown, with nothing
 * behind it).
 * 2026-12-01 (user decision): once notifications are allowed, a short line "Get order alerts even when the
 * dashboard is closed" with a button that opens the steps for this device (BackgroundAlertsDialog). The
 * modal also opens by itself while notifications are allowed and it hasn't been closed in this session
 * (sessionStorage, store/backgroundAlerts.ts) - only for accounts with a brand, like the banner.
 * 2026-12-03 (user request): the list below is now the received notifications (NotificationList,
 * useNotificationInbox) instead of a fixed empty state. The badge shows the unread count; the red dot
 * still means "notifications aren't turned on" when nothing is unread.
 */
export const NotificationBell = () => {
    const { t } = useTranslation();
    const { permission, enable } = useNotificationPermission();
    const { user } = useAuth();
    const [stepsOpen, setStepsOpen] = useState(false);
    const [dismissed, setDismissed] = useState(backgroundAlertsDismissed);
    // Controlled so opening a notification closes the popover.
    const [open, setOpen] = useState(false);
    const unread = useNotificationInbox(state => state.items.filter(i => !i.read).length);
    // Derived, not an effect: opens as soon as permission becomes 'granted' (e.g. right after enabling).
    const autoOpen = !!user?.brandId && permission === 'granted' && !dismissed;

    const onStepsOpenChange = (open: boolean) => {
        setStepsOpen(open);
        if (!open) {
            dismissBackgroundAlerts();
            setDismissed(true);
        }
    };

    return (
        <>
            <Popover open={open} onOpenChange={setOpen}>
                <PopoverTrigger asChild>
                    <button
                        type="button"
                        aria-label={t('dashboard.notifications.title')}
                        className="relative w-9 h-9 md:w-10 md:h-10 flex items-center justify-center rounded-full hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-400 transition-colors"
                    >
                        <Bell className="w-5 h-5" />
                        {unread > 0 ? (
                            <span className="absolute top-1 right-1 min-w-4 h-4 px-1 rounded-full bg-red-500 text-white text-[10px] font-bold leading-4 text-center border border-white dark:border-slate-900">
                                {unread > 9 ? '9+' : unread}
                            </span>
                        ) : permission === 'default' && (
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

                    {permission === 'granted' && (
                        <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-slate-50 dark:bg-slate-700/50 px-3 py-2">
                            <p className="text-xs text-slate-600 dark:text-slate-300">{t('dashboard.notifications.background.line')}</p>
                            <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setStepsOpen(true)}
                                className="shrink-0 h-8 text-xs dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                            >
                                {t('dashboard.notifications.background.showSteps')}
                            </Button>
                        </div>
                    )}

                    <NotificationList onNavigate={() => setOpen(false)} />
                </PopoverContent>
            </Popover>
            <BackgroundAlertsDialog open={stepsOpen || autoOpen} onOpenChange={onStepsOpenChange} />
        </>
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
    // 2026-12-01 (user request): the Enable button shows whenever notifications aren't on - dismissed banner,
    // closed prompt or blocked. Blocked: browsers never reopen the prompt, so the click re-checks instead -
    // allowed meanwhile from the lock icon = alerts turn on now; still blocked = the "blocked" toast
    // (useNotificationPermission.enable).
    if (permission === 'denied') {
        return (
            <div className="rounded-lg bg-slate-50 dark:bg-slate-700/50 px-3 py-2.5">
                <div className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300">
                    <BellOff className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{t('dashboard.notifications.statusBlocked')}</span>
                </div>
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
