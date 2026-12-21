import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import type { Order } from '@/types/dashboardTypes';

/**
 * 2026-12-12 (backend ARCHITECTURE_REVIEW M57): whether this order reached the outlet's POS (Petpooja).
 * Only the two outcomes are shown - "Sent to POS" / "POS failed"; queued/retrying and non-POS orders show
 * nothing (the order works the same either way: the dashboard stays fully usable for POS outlets).
 */
export function PosPushBadge({ status }: { status: Order['posPush'] }) {
    const { t } = useTranslation();
    if (status !== 'SENT' && status !== 'FAILED') {
        return null;
    }
    const sent = status === 'SENT';
    return (
        <Badge
            variant="outline"
            className={`text-[10px] font-black uppercase tracking-wider ${sent
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-400'
                : 'border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-400'}`}
        >
            {t(sent ? 'dashboard.orders.card.posSent' : 'dashboard.orders.card.posFailed')}
        </Badge>
    );
}
