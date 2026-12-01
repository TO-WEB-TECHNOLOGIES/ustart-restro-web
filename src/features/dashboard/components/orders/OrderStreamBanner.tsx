import { WifiOff, RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import type { StreamStatus } from '@/api/sse';

interface OrderStreamBannerProps {
    status: StreamStatus;
    onReconnect: () => void;
}

/**
 * 2026-11-16: tells the restaurant when the live order stream is down and how to get it back.
 * - reconnecting: the app is already retrying on its own (backoff); "Reconnect now" skips the wait.
 * - stopped: retrying gave up (the server refused access even after a token refresh, or the session
 *   ended); the restaurant must reconnect, and if that fails, log in again.
 * Hidden while connecting or live. Built from the shared Button (no shadcn Alert in this project yet).
 */
export const OrderStreamBanner = ({ status, onReconnect }: OrderStreamBannerProps) => {
    const { t } = useTranslation();
    if (status !== 'reconnecting' && status !== 'stopped') return null;
    const stopped = status === 'stopped';

    return (
        <div
            role="alert"
            className={`flex flex-col sm:flex-row sm:items-center gap-3 rounded-2xl border p-4 ${stopped
                ? 'bg-rose-50 border-rose-200 text-rose-900 dark:bg-rose-950/30 dark:border-rose-900/50 dark:text-rose-100'
                : 'bg-amber-50 border-amber-200 text-amber-900 dark:bg-amber-950/30 dark:border-amber-900/50 dark:text-amber-100'}`}
        >
            <WifiOff className={`w-5 h-5 shrink-0 ${stopped ? 'text-rose-600 dark:text-rose-400' : 'text-amber-600 dark:text-amber-400'}`} />
            <div className="flex-1 min-w-0">
                <p className="text-sm font-bold">
                    {stopped ? t('dashboard.orders.stream.stoppedTitle') : t('dashboard.orders.stream.pausedTitle')}
                </p>
                <p className="text-xs mt-0.5 opacity-90">
                    {stopped ? t('dashboard.orders.stream.stoppedBody') : t('dashboard.orders.stream.pausedBody')}
                </p>
            </div>
            <Button variant="outline" size="sm" onClick={onReconnect} className="shrink-0 gap-2 bg-white dark:bg-slate-900">
                <RefreshCw className="w-3.5 h-3.5" />
                {stopped ? t('dashboard.orders.stream.reconnect') : t('dashboard.orders.stream.reconnectNow')}
            </Button>
        </div>
    );
};
