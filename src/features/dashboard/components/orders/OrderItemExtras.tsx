import { useTranslation } from 'react-i18next';
import type { OrderItem } from '@/types/dashboardTypes';

/**
 * 2026-11-16: an order line's chosen options / add-ons and the customer's note for it, shown under the
 * item name on every order card. The backend sends both (restro-orders.md); the cards didn't show them
 * before. Renders nothing when the line has neither.
 */
export const OrderItemExtras = ({ item }: { item: OrderItem }) => {
    const { t } = useTranslation();
    const addons = item.addons ?? [];
    if (addons.length === 0 && !item.instruction) return null;
    return (
        <div className="flex flex-col gap-0.5">
            {addons.length > 0 && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">+ {addons.join(', ')}</p>
            )}
            {item.instruction && (
                <p className="text-[11px] italic text-orange-700 dark:text-orange-300 leading-snug">
                    {t('dashboard.orders.card.itemNote')}: {item.instruction}
                </p>
            )}
        </div>
    );
};
