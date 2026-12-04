import { useState } from 'react';
import { useLiveOrders } from "../../hooks/useOrdersData";
import { useFocusedOrder } from "../../hooks/useFocusedOrder";
import { OrdersTabs } from "../../components/orders/OrdersTabs";
import { ActiveOrderCard } from "../../components/orders/ActiveOrderCard";
import { ProcessingOrderCard } from "../../components/orders/ProcessingOrderCard";
import NoOrdersScreen from "../../components/orders/NoOrdersScreen";
import { OrderStreamBanner } from "../../components/orders/OrderStreamBanner";
import ComingSoonModal from "../../components/orders/ComingSoonModal";
import { OrderItemsModal } from "../../components/orders/OrderItemsModal";
import type { Order } from "../../api/mockDashboard";

export const Orders = () => {
    // 2026-11-16: live order stream for the outlet chosen in the header (useLiveOrders).
    const { activeTab, setActiveTab, counts, orders, actions, streamStatus, reconnect } = useLiveOrders();
    const [isComingSoonOpen, setIsComingSoonOpen] = useState(false);
    const [selectedOrderForItems, setSelectedOrderForItems] = useState<Order | null>(null);

    // Active tabs: oldest first (work on those first). Completed arrives newest first; keep it.
    const sortedOrders = activeTab === 'Completed' ? orders : [...orders].sort((a, b) => a.createdAt - b.createdAt);
    // 2026-12-03: ?orderId= from a notification - opens that order's tab and highlights its card.
    const highlightedId = useFocusedOrder(setActiveTab, sortedOrders.map(o => o.id));

    return (
        <div className="space-y-6 max-w-[1600px] p-4 md: p-6 mb-8 pb-20 w-full h-full relative">
            <OrdersTabs
                activeTab={activeTab}
                onTabChange={setActiveTab}
                counts={counts}
                streamStatus={streamStatus}
                onRushHourClick={() => setIsComingSoonOpen(true)}
            />

            {/* 2026-11-16: shown only while the live stream is down, with a way to reconnect. */}
            <OrderStreamBanner status={streamStatus} onReconnect={reconnect} />

            <ComingSoonModal
                isOpen={isComingSoonOpen}
                onClose={() => setIsComingSoonOpen(false)}
            />

            <OrderItemsModal
                isOpen={!!selectedOrderForItems}
                onClose={() => setSelectedOrderForItems(null)}
                order={selectedOrderForItems}
            />

            {sortedOrders.length === 0 ? (
                <div className="flex-1 flex h-full items-center justify-center">
                    <NoOrdersScreen stage={activeTab} />
                </div>
            ) : (
                <div className="flex flex-col gap-6 w-full">
                    {sortedOrders.map(order => (
                        // id + ring: the notification target (useFocusedOrder scrolls to it).
                        <div
                            key={order.id}
                            id={`order-${order.id}`}
                            className={`rounded-2xl transition-shadow ${highlightedId === order.id ? 'ring-4 ring-secondary-orange/70 dark:ring-brown/80' : ''}`}
                        >
                        {activeTab === 'New' ? (
                            <ActiveOrderCard
                                key={order.id}
                                order={order}
                                onAccept={actions.acceptOrder}
                                onReject={actions.rejectOrder}
                            />
                        ) : (
                            <ProcessingOrderCard
                                key={order.id}
                                order={order}
                                // Only Preparing has an action (mark ready); pickup comes from the delivery partner.
                                onAction={activeTab === 'Preparing' ? actions.markReady : () => { }}
                                onExtendTime={(minutes: number) => actions.extendTime(order.id, minutes)}
                                onCancel={(reason: string) => actions.cancelOrder(order.id, reason)}
                                onShowMore={setSelectedOrderForItems}
                            />
                        )}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};
