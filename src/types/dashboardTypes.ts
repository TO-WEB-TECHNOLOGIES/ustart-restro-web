// 2026-12-05: StatMetric removed with the mock stats (cards use ordersApi DashboardStats).
export interface OrderItem {
    name: string;
    quantity: number;
    price: number;
    description?: string;
    itemType?: 'veg' | 'egg' | 'non_veg';
    variant?: string;
    addons?: string[];
    instruction?: string;
}

export type OrderStatus =
    | 'ORDER_CREATED_BY_CUSTOMER'
    | 'ORDER_APPROVED_BY_RESTRO'
    | 'ORDER_REJECTED_BY_RESTRO'
    | 'DELIVERY_PARTNER_ASSIGNED'
    | 'TIME_EXTENDED_BY_RESTRO'
    | 'DELIVERY_PARTNER_AT_RESTRO'
    | 'ORDER_READY_BY_RESTRO'
    | 'ORDER_PICKED'
    | 'DELIVERY_PARTNER_AT_STATION'
    | 'CUSTOMER_NOT_RESPONDING'
    | 'DELIVERED'
    | 'CANCELLED_BY_CUSTOMER'
    | 'UNDELIVERABLE_BY_DELIVER_PARTNER'
    | 'CANCELLED_BY_RESTRO'
    | 'CANCELLED_BY_USTART';

export interface Order {
    id: string;
    customer: {
        name: string;
        phone: string;
        totalOrders?: number; // "ORDERED 5 TIMES" badge
    };
    items: OrderItem[];
    amount: number;
    status: OrderStatus;
    createdAt: number; // Timestamp
    paymentMethod: 'PAID' | 'CASH_ON_DELIVERY';
    deliveryAddress: string;
    distanceFromRestroToCustomer: number; // in km
    isRush?: boolean;
    giftMessage?: string;
    restaurantInstructions?: string;
    prepTime?: number; // Minutes
    logs?: { status: OrderStatus; timestamp: number }[];
    rejectionReason?: string;
    deliveryPartner?: {
        name: string;
        phone: string;
        // 2026-11-16: optional - the backend doesn't send the partner's distance yet (pickup ETA instead).
        distanceFromRestro?: number; // in km
        pickupEtaMinutes?: number;
        otp?: string;
    };
    // 2026-11-16: server deadline (ms) to accept a new order; after it the server auto-cancels it.
    acceptBy?: number;
    // 2026-11-16: server's expected ready time (ms): accept time + prep time + extensions.
    estimatedReadyAt?: number;
    discountAmount?: number;
    discountCoupon?: string;
    restroId: string;
    // 2026-12-12 (backend M57): POS push status of the order (POS-linked outlets only); undefined = not a POS order.
    posPush?: 'SENT' | 'FAILED' | 'PENDING';
}

export interface OutletStatus {
    isOpen: boolean;
    openCount?: number;
    closedCount?: number;
}
