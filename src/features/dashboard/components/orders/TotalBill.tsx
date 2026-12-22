import { useTranslation } from 'react-i18next';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type { Order } from '@/types/dashboardTypes';

/**
 * The "Total Bill" label of every order card. With an offer, hovering (or focusing) it shows the discount; without
 * one there is no tooltip and the label looks the same.
 */
export const TotalBill = ({ order }: { order: Order }) => {
    const { t } = useTranslation();
    if (!order.discountAmount) {
        return (
            <div className="relative">
                <TotalBillLabel />
            </div>
        );
    }
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <button type="button" className="relative cursor-help">
                    <TotalBillLabel />
                </button>
            </TooltipTrigger>
            <TooltipContent side="top" sideOffset={6} className="px-3 py-2 min-w-48">
                <div className="flex items-center justify-between gap-4 text-xs">
                    <span className="opacity-80">
                        {t('dashboard.orders.card.promo')}{order.discountCoupon ? ` (${order.discountCoupon})` : ''}
                    </span>
                    <span className="font-mono">-₹{order.discountAmount}</span>
                </div>
                <div className="mt-1.5 pt-1.5 border-t border-dashed border-current/30 flex items-center justify-between gap-4 text-xs font-bold">
                    <span>{t('dashboard.orders.card.totalAmount')}</span>
                    <span className="font-mono">₹{order.amount.toFixed(2)}</span>
                </div>
            </TooltipContent>
        </Tooltip>
    );
};

const TotalBillLabel = () => {
    const { t } = useTranslation();
    return (
        <>
            <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
                {t('dashboard.orders.card.totalAmount')}
            </p>
            <div className="absolute -bottom-1 left-0 w-full border-b border-dashed border-slate-300 dark:border-slate-600" />
        </>
    );
};
