import { useCallback, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useShallow } from 'zustand/react/shallow';
import { toast } from 'sonner';
import { showTestNotification, watchNotificationPermission } from '@/lib/browserNotifications';
import { useNotificationStore } from '../store/useNotificationStore';

/**
 * 2026-11-30: notification permission for the banner and the bell. Keeps the stored permission in step
 * with the browser (site-settings changes, and coming back to the tab after changing it elsewhere), and
 * wraps the Enable click: ask the browser, then confirm with a test notification or explain a refusal.
 */
export const useNotificationPermission = () => {
    const { t } = useTranslation();
    const { permission, promptDismissed, refreshPermission, requestPermission, dismissPrompt } =
        useNotificationStore(useShallow(state => ({
            permission: state.permission,
            promptDismissed: state.promptDismissed,
            refreshPermission: state.refreshPermission,
            requestPermission: state.requestPermission,
            dismissPrompt: state.dismissPrompt,
        })));

    useEffect(() => {
        refreshPermission();
        const unwatch = watchNotificationPermission(refreshPermission);
        // Browsers without the Permissions API: re-read when the user comes back to the tab.
        const onVisible = () => {
            if (document.visibilityState === 'visible') refreshPermission();
        };
        document.addEventListener('visibilitychange', onVisible);
        return () => {
            unwatch();
            document.removeEventListener('visibilitychange', onVisible);
        };
    }, [refreshPermission]);

    const enable = useCallback(async () => {
        const result = await requestPermission();
        if (result === 'granted') {
            showTestNotification(t('dashboard.notifications.testTitle'), t('dashboard.notifications.testBody'));
            toast.success(t('dashboard.notifications.enabledToast'));
        } else if (result === 'denied') {
            toast.error(t('dashboard.notifications.blockedToast'));
        }
        // 'default' = the user closed the browser prompt without choosing; nothing to say.
    }, [requestPermission, t]);

    return { permission, promptDismissed, enable, dismissPrompt };
};
