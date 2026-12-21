import type { Order, OrderItem, OrderStatus } from '@/types/dashboardTypes';
import { formatAddress } from '../components/OutletInfo/outletInfoFormat';

/**
 * 2026-11-16: backend restaurant order (RestroOrderDTO, docs/integration-docs/restro-orders.md in
 * ustart-backend) -> the dashboard's existing `Order` type, so the order cards keep their shape.
 *
 * Status mapping: the backend has three numeric tracks (order, restaurant, logistics); the cards use one
 * string status. Derived from the order status, refined by the logistics status while the kitchen works
 * (partner assigned / at the restaurant). Timeline entries are mapped the same way.
 */

/** Backend RestroOrderDTO as received (JSON). */
export interface RestroOrderDto {
    orderId: string;
    brandId: string;
    restroId: string;
    restroName: string;
    status: number;
    restroStatus: number;
    logisticsStatus: number;
    paymentMode: number;
    amount: number;
    customer: { name: string; phone: string | null; totalOrders: number };
    deliveryAddress: string | null;
    distanceKm: number | null;
    items: {
        name: string;
        variant: string | null;
        description: string | null;
        foodType: 'VEG' | 'NON_VEG' | 'CONTAINS_EGG';
        quantity: number;
        price: number;
        addons: string[];
        instruction: string | null;
    }[];
    instructions: string | null;
    discountAmount: number | null;
    discountCoupon: string | null;
    placedAt: string;
    acceptBy: string | null;
    prepTimeMinutes: number | null;
    prepExtendedMinutes: number | null;
    estimatedReadyAt: string | null;
    deliveryPartner: { name: string; phone: string; pickupEtaMinutes: number | null; otp: string | null } | null;
    logs: { track: 'ORDER' | 'RESTRO' | 'LOGISTICS'; status: number; comment: string | null; at: string }[];
    cancellationReason: string | null;
    updatedAt: string;
    /** 2026-12-12 (backend M57): POS push status; null = not a POS order. */
    posPush: 'SENT' | 'FAILED' | 'PENDING' | null;
}

/** Backend order status codes (orders.status). */
const ORDER = {
    PLACED: 2, ACCEPTED: 3, PREPARING: 4, READY: 5, PICKED_UP: 6, OUT_FOR_DELIVERY: 7, DELIVERED: 8,
    REJECTED: 9, CANCELLED_BY_CUSTOMER: 10, CANCELLED_BY_RESTRO: 11, CANCELLED_BY_USTART: 12, UNDELIVERABLE: 13,
} as const;

/** Backend logistics status codes used by the cards. */
const LOGISTICS = { PARTNER_ASSIGNED: 4, REACHING_PICKUP: 5, AT_PICKUP: 6, PICKED_UP: 7 } as const;

const ORDER_STATUS: Record<number, OrderStatus> = {
    [ORDER.PLACED]: 'ORDER_CREATED_BY_CUSTOMER',
    [ORDER.ACCEPTED]: 'ORDER_APPROVED_BY_RESTRO',
    [ORDER.PREPARING]: 'ORDER_APPROVED_BY_RESTRO',
    [ORDER.READY]: 'ORDER_READY_BY_RESTRO',
    [ORDER.PICKED_UP]: 'ORDER_PICKED',
    [ORDER.OUT_FOR_DELIVERY]: 'ORDER_PICKED',
    // 2026-11-16: the seller's view ends at pickup (backend SellerView); anything later shows as picked up.
    [ORDER.DELIVERED]: 'ORDER_PICKED',
    [ORDER.REJECTED]: 'ORDER_REJECTED_BY_RESTRO',
    [ORDER.CANCELLED_BY_CUSTOMER]: 'CANCELLED_BY_CUSTOMER',
    [ORDER.CANCELLED_BY_RESTRO]: 'CANCELLED_BY_RESTRO',
    [ORDER.CANCELLED_BY_USTART]: 'CANCELLED_BY_USTART',
    [ORDER.UNDELIVERABLE]: 'ORDER_PICKED',
};

const FOOD_TYPE: Record<string, OrderItem['itemType']> = { VEG: 'veg', NON_VEG: 'non_veg', CONTAINS_EGG: 'egg' };

/**
 * Backend timestamps are IST wall-clock without a zone ("2026-11-15T12:00:00"); read them as IST so
 * countdowns are right on a device set to another zone.
 */
export const parseIst = (value: string | null | undefined): number | undefined => {
    if (!value) return undefined;
    const hasZone = /([zZ]|[+-]\d{2}:?\d{2})$/.test(value);
    return new Date(hasZone ? value : `${value}+05:30`).getTime();
};

const cardStatus = (dto: RestroOrderDto): OrderStatus => {
    const base = ORDER_STATUS[dto.status] ?? 'ORDER_CREATED_BY_CUSTOMER';
    if (dto.status === ORDER.ACCEPTED || dto.status === ORDER.PREPARING) {
        if (dto.logisticsStatus === LOGISTICS.AT_PICKUP) return 'DELIVERY_PARTNER_AT_RESTRO';
        if (dto.logisticsStatus === LOGISTICS.PARTNER_ASSIGNED || dto.logisticsStatus === LOGISTICS.REACHING_PICKUP) {
            return 'DELIVERY_PARTNER_ASSIGNED';
        }
    }
    return base;
};

/** Timeline: one entry per meaningful backend log row, in the cards' status vocabulary. */
const timeline = (dto: RestroOrderDto): Order['logs'] => {
    const logs: NonNullable<Order['logs']> = [];
    for (const log of dto.logs ?? []) {
        const timestamp = parseIst(log.at) ?? 0;
        let status: OrderStatus | undefined;
        if (log.track === 'ORDER' && log.status !== ORDER.PREPARING) {
            status = ORDER_STATUS[log.status];
        } else if (log.track === 'RESTRO' && log.comment === 'Prep time extended') {
            status = 'TIME_EXTENDED_BY_RESTRO';
        } else if (log.track === 'LOGISTICS') {
            if (log.status === LOGISTICS.PARTNER_ASSIGNED) status = 'DELIVERY_PARTNER_ASSIGNED';
            else if (log.status === LOGISTICS.AT_PICKUP) status = 'DELIVERY_PARTNER_AT_RESTRO';
            else if (log.status === LOGISTICS.PICKED_UP) status = 'ORDER_PICKED';
        }
        if (status) logs.push({ status, timestamp });
    }
    return logs;
};

export const toOrder = (dto: RestroOrderDto): Order => ({
    id: dto.orderId,
    restroId: dto.restroId,
    customer: {
        name: dto.customer?.name ?? '',
        // The backend hides the number once the order is finished (privacy).
        phone: dto.customer?.phone ?? '',
        totalOrders: dto.customer?.totalOrders ?? 0,
    },
    items: (dto.items ?? []).map((i) => ({
        name: i.name,
        quantity: i.quantity,
        price: i.price,
        description: i.description ?? undefined,
        itemType: FOOD_TYPE[i.foodType],
        variant: i.variant ?? undefined,
        addons: i.addons ?? [],
        instruction: i.instruction ?? undefined,
    })),
    amount: dto.amount ?? 0,
    status: cardStatus(dto),
    createdAt: parseIst(dto.placedAt) ?? Date.now(),
    acceptBy: parseIst(dto.acceptBy),
    estimatedReadyAt: parseIst(dto.estimatedReadyAt),
    paymentMethod: dto.paymentMode === 1 ? 'CASH_ON_DELIVERY' : 'PAID',
    // 2026-12-04 (user request): the backend stores addresses pipe-joined ("line1|line2|landmark|city|state|
    // pincode"); show them comma-separated, empty parts dropped - same helper as outlet addresses.
    deliveryAddress: formatAddress(dto.deliveryAddress),
    distanceFromRestroToCustomer: dto.distanceKm ?? 0,
    restaurantInstructions: dto.instructions ?? undefined,
    // Cards count the prep timer from acceptance, so they need the total including extensions.
    prepTime: dto.prepTimeMinutes != null ? dto.prepTimeMinutes + (dto.prepExtendedMinutes ?? 0) : undefined,
    logs: timeline(dto),
    rejectionReason: dto.cancellationReason ?? undefined,
    deliveryPartner: dto.deliveryPartner ? {
        name: dto.deliveryPartner.name,
        phone: dto.deliveryPartner.phone,
        pickupEtaMinutes: dto.deliveryPartner.pickupEtaMinutes ?? undefined,
        otp: dto.deliveryPartner.otp ?? undefined,
    } : undefined,
    discountAmount: dto.discountAmount ?? undefined,
    discountCoupon: dto.discountCoupon ?? undefined,
    posPush: dto.posPush ?? undefined,
});
