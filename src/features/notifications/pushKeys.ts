/**
 * Backend push type -> translation key (dashboard.notifications.push.*). 2026-12-03: moved out of
 * usePushNotifications so the bell's list (NotificationList) shows the same texts, in the current language.
 */
export const PUSH_KEYS: Record<string, string> = {
    RESTRO_NEW_ORDER: 'newOrder',
    RESTRO_ACCEPT_REMINDER: 'acceptReminder',
    RESTRO_ORDER_CANCELLED: 'cancelled',
};
