import { shortOrderId } from '@/utils/orderFormat';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PUSH_KEYS } from '../pushKeys';
import { notificationPath, useNotificationInbox, type InboxNotification } from '../store/useNotificationInbox';

/**
 * 2026-12-03 (user request): the received notifications inside the header bell (useNotificationInbox).
 * Unread rows are tinted with a dot; clicking a row marks it read and opens that order on the Orders page.
 * "Mark all as read" and "Clear all" act on the whole list. Each row shows the dashboard favicon, like the
 * system notification. `onNavigate` closes the popover.
 */
export const NotificationList = ({ onNavigate }: { onNavigate: () => void }) => {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const items = useNotificationInbox(state => state.items);
    const markRead = useNotificationInbox(state => state.markRead);
    const markAllRead = useNotificationInbox(state => state.markAllRead);
    const clearAll = useNotificationInbox(state => state.clearAll);
    const unread = items.filter(i => !i.read).length;

    if (items.length === 0) {
        return (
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
        );
    }

    const open = (n: InboxNotification) => {
        markRead(n.id);
        onNavigate();
        navigate(notificationPath(n));
    };

    return (
        <div className="mt-3">
            <div className="flex items-center justify-between gap-2 mb-2">
                <Button
                    size="sm"
                    variant="ghost"
                    disabled={unread === 0}
                    onClick={markAllRead}
                    className="h-7 px-2 text-xs text-slate-600 dark:text-slate-300 dark:hover:bg-slate-700"
                >
                    {t('dashboard.notifications.markAllRead')}
                </Button>
                <Button
                    size="sm"
                    variant="ghost"
                    onClick={clearAll}
                    className="h-7 px-2 text-xs text-slate-600 dark:text-slate-300 dark:hover:bg-slate-700"
                >
                    {t('dashboard.notifications.clearAll')}
                </Button>
            </div>
            <ul className="max-h-80 overflow-y-auto -mx-1 space-y-1">
                {items.map(n => (
                    <li key={n.id}>
                        <NotificationRow notification={n} onOpen={() => open(n)} />
                    </li>
                ))}
            </ul>
        </div>
    );
};

const NotificationRow = ({ notification: n, onOpen }: { notification: InboxNotification; onOpen: () => void }) => {
    const { t, i18n } = useTranslation();
    // Known types use this app's texts (current language); anything else shows what the push carried.
    const key = n.type ? PUSH_KEYS[n.type] : undefined;
    const title = key ? t(`dashboard.notifications.push.${key}.title`, { orderId: n.orderId ? shortOrderId(n.orderId) : '' }) : n.title;
    const body = key ? t(`dashboard.notifications.push.${key}.body`) : n.body;

    return (
        <button
            type="button"
            onClick={onOpen}
            className={`w-full flex items-start gap-3 rounded-lg px-2 py-2 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-700/50 ${n.read ? '' : 'bg-orange-50/70 dark:bg-slate-700/40'}`}
        >
            <img src="/icon.png" alt="" className="w-8 h-8 rounded-full shrink-0" />
            <span className="min-w-0 flex-1">
                <span className={`block text-sm truncate ${n.read ? 'text-slate-600 dark:text-slate-300' : 'font-semibold text-slate-900 dark:text-white'}`}>
                    {title}
                </span>
                {body && <span className="block text-xs text-slate-500 dark:text-slate-400 line-clamp-2">{body}</span>}
                <span className="block text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                    {timeAgo(n.receivedAt, i18n.language)}
                </span>
            </span>
            {!n.read && <span className="mt-1.5 w-2 h-2 rounded-full bg-secondary-orange shrink-0" aria-label={t('dashboard.notifications.unread')} />}
        </button>
    );
};

/** "5 minutes ago" in the dashboard language; no date library in this project. */
const timeAgo = (at: number, language: string) => {
    const minutes = Math.round((at - Date.now()) / 60000);
    const fmt = new Intl.RelativeTimeFormat(language, { numeric: 'auto' });
    if (Math.abs(minutes) < 60) return fmt.format(minutes, 'minute');
    const hours = Math.round(minutes / 60);
    if (Math.abs(hours) < 24) return fmt.format(hours, 'hour');
    return fmt.format(Math.round(hours / 24), 'day');
};
