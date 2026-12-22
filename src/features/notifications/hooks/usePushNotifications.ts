import { shortOrderId } from '@/utils/orderFormat';
import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useAuth } from '@/context/AuthContext';
import { onForegroundPush, registerPushToken, type PushData } from '@/lib/firebaseMessaging';
import { playAlertChime } from '@/lib/alertSound';
import { INBOX_MESSAGE, takeInboxPushes } from '@/lib/pushInbox';
import { PUSH_KEYS } from '../pushKeys';
import { useNotificationStore } from '../store/useNotificationStore';
import { notificationPath, useNotificationInbox } from '../store/useNotificationInbox';

/** 2026-12-03: minimum gap between token re-registrations triggered by the tab becoming visible. */
const REREGISTER_MS = 10 * 60 * 1000;

/**
 * 2026-12-01: web push on the partner dashboard (phase 2). Mounted once in DashboardLayout.
 * - Registers this browser's push token whenever notifications are allowed (on load, and right after the
 *   user turns them on from the banner or the bell - the permission store changes, this effect re-runs).
 *   Only for accounts with a brand: accounts under review get no orders.
 * - A push that arrives while a dashboard tab is visible shows a toast + chime instead of a system popup
 *   (user decision); the service worker shows system notifications when no tab is visible. The order list
 *   itself updates from the live order stream, not from the push.
 * - 2026-12-03 (user request): every push also goes into the bell's list (useNotificationInbox): visible-tab
 *   pushes directly; pushes the service worker got meanwhile are collected from its inbox on load, when the
 *   worker says it saved one, and when the tab comes back into view. The toast's button opens that order.
 */
export const usePushNotifications = () => {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const { user } = useAuth();
    const permission = useNotificationStore(state => state.permission);
    const hasBrand = !!user?.brandId;
    const addToInbox = useNotificationInbox(state => state.add);

    // 2026-12-03: collect what the service worker received while no tab was visible.
    useEffect(() => {
        if (!hasBrand) return;
        const collect = () => void takeInboxPushes().then(addToInbox);
        collect();
        const onWorkerMessage = (e: MessageEvent) => {
            if (e.data?.type === INBOX_MESSAGE) collect();
        };
        const onVisible = () => {
            if (document.visibilityState === 'visible') collect();
        };
        navigator.serviceWorker?.addEventListener('message', onWorkerMessage);
        document.addEventListener('visibilitychange', onVisible);
        return () => {
            navigator.serviceWorker?.removeEventListener('message', onWorkerMessage);
            document.removeEventListener('visibilitychange', onVisible);
        };
    }, [hasBrand, addToInbox]);

    useEffect(() => {
        if (!hasBrand || permission !== 'granted') return;
        void registerPushToken();
        // 2026-12-03: also re-register when the tab comes back into view (at most every 10 min), so a token
        // that died while the dashboard stayed open is replaced without a reload (seen on 2026-12-02).
        let last = Date.now();
        const onVisible = () => {
            if (document.visibilityState !== 'visible' || Date.now() - last < REREGISTER_MS) return;
            last = Date.now();
            void registerPushToken();
        };
        document.addEventListener('visibilitychange', onVisible);
        return () => document.removeEventListener('visibilitychange', onVisible);
    }, [hasBrand, permission]);

    useEffect(() => {
        if (!hasBrand || permission !== 'granted') return;
        let unsubscribe: (() => void) | null = null;
        let cancelled = false;
        void onForegroundPush((data: PushData) => {
            const key = data.type ? PUSH_KEYS[data.type] : undefined;
            if (!key) return;
            const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
            const link = { orderId: data.orderId ?? null, restroId: data.restroId ?? null };
            addToInbox([{
                id,
                type: data.type ?? null,
                ...link,
                title: data.title ?? '',
                body: data.body ?? '',
                receivedAt: Date.now(),
            }]);
            playAlertChime();
            const show = key === 'cancelled' ? toast.warning : toast.info;
            show(t(`dashboard.notifications.push.${key}.title`, { orderId: data.orderId ? shortOrderId(data.orderId) : '' }), {
                description: t(`dashboard.notifications.push.${key}.body`),
                // New orders and reminders wait for the user; a cancellation can fade.
                duration: key === 'cancelled' ? 8000 : Infinity,
                action: {
                    label: t('dashboard.notifications.push.view'),
                    // 2026-12-03: opens this order (was the orders list) and counts as read.
                    onClick: () => {
                        useNotificationInbox.getState().markRead(id);
                        navigate(notificationPath(link));
                    },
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
    }, [hasBrand, permission, navigate, t, addToInbox]);
};
