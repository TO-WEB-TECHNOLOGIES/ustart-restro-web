import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useAuth } from '@/context/AuthContext';
import { onForegroundPush, registerPushToken, type PushData } from '@/lib/firebaseMessaging';
import { playAlertChime } from '@/lib/alertSound';
import { useNotificationStore } from '../store/useNotificationStore';

const ORDERS_PATH = '/dashboard/orders';

/** Backend push type -> translation key (dashboard.notifications.push.*). */
const PUSH_KEYS: Record<string, string> = {
    RESTRO_NEW_ORDER: 'newOrder',
    RESTRO_ACCEPT_REMINDER: 'acceptReminder',
    RESTRO_ORDER_CANCELLED: 'cancelled',
};

/**
 * 2026-12-01: web push on the partner dashboard (phase 2). Mounted once in DashboardLayout.
 * - Registers this browser's push token whenever notifications are allowed (on load, and right after the
 *   user turns them on from the banner or the bell - the permission store changes, this effect re-runs).
 *   Only for accounts with a brand: accounts under review get no orders.
 * - A push that arrives while a dashboard tab is visible shows a toast + chime instead of a system popup
 *   (user decision); the service worker shows system notifications when no tab is visible. The order list
 *   itself updates from the live order stream, not from the push.
 */
export const usePushNotifications = () => {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const { user } = useAuth();
    const permission = useNotificationStore(state => state.permission);
    const hasBrand = !!user?.brandId;

    useEffect(() => {
        if (!hasBrand || permission !== 'granted') return;
        void registerPushToken();
    }, [hasBrand, permission]);

    useEffect(() => {
        if (!hasBrand || permission !== 'granted') return;
        let unsubscribe: (() => void) | null = null;
        let cancelled = false;
        void onForegroundPush((data: PushData) => {
            const key = data.type ? PUSH_KEYS[data.type] : undefined;
            if (!key) return;
            playAlertChime();
            const show = key === 'cancelled' ? toast.warning : toast.info;
            show(t(`dashboard.notifications.push.${key}.title`, { orderId: data.orderId ?? '' }), {
                description: t(`dashboard.notifications.push.${key}.body`),
                // New orders and reminders wait for the user; a cancellation can fade.
                duration: key === 'cancelled' ? 8000 : Infinity,
                action: {
                    label: t('dashboard.notifications.push.view'),
                    onClick: () => navigate(ORDERS_PATH),
                },
            });
        }).then(off => {
            if (cancelled) off();
            else unsubscribe = off;
        });
        return () => {
            cancelled = true;
            unsubscribe?.();
        };
    }, [hasBrand, permission, navigate, t]);
};
