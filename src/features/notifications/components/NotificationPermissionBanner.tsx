import { BellRing } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/AuthContext';
import { useNotificationPermission } from '../hooks/useNotificationPermission';

/**
 * 2026-11-30 (user request): shown at the top of every dashboard page while the browser hasn't been asked
 * for notification permission yet. 2026-12-01 (user decision): "Not now" hides it only until the page is
 * reloaded (nothing stored), so it is back on every load and login while notifications aren't allowed;
 * the header bell always keeps an Enable button. Not shown when the browser can't do notifications,
 * when they're already allowed or blocked (a blocked site can't ask again - the bell explains how to
 * unblock), or before the account has a brand (no orders to alert about while under review).
 * 2026-12-01 (user decision): stays this simple - one button for the browser's Allow prompt. The
 * "alerts with the dashboard closed" steps live in the bell (BackgroundAlertsDialog), not here.
 */
export const NotificationPermissionBanner = () => {
    const { t } = useTranslation();
    const { user } = useAuth();
    const { permission, promptDismissed, enable, dismissPrompt } = useNotificationPermission();

    if (!user?.brandId || permission !== 'default' || promptDismissed) return null;

    return (
        <div className="px-3 md:px-8 pt-4">
            <Alert className="border-orange-200 bg-orange-50 text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
                <BellRing className="text-secondary-orange" />
                <AlertTitle className="font-bold">{t('dashboard.notifications.promptTitle')}</AlertTitle>
                <AlertDescription className="text-slate-600 dark:text-slate-400">
                    <p>{t('dashboard.notifications.promptBody')}</p>
                    <div className="flex flex-wrap gap-2 mt-2">
                        <Button
                            size="sm"
                            onClick={enable}
                            className="bg-secondary-orange hover:bg-secondary-orange/90 dark:bg-brown dark:hover:bg-brown/90 text-white font-bold"
                        >
                            {t('dashboard.notifications.enable')}
                        </Button>
                        <Button
                            size="sm"
                            variant="ghost"
                            onClick={dismissPrompt}
                            className="text-slate-600 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                        >
                            {t('dashboard.notifications.notNow')}
                        </Button>
                    </div>
                </AlertDescription>
            </Alert>
        </div>
    );
};
