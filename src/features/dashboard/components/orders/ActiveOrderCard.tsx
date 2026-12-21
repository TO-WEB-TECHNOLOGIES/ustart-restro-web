import { useState, useEffect } from 'react';
import { Clock, Phone, Utensils, MapPin, Loader2, Store, Minus, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Order } from '../../api/mockDashboard';
import { RejectOrderModal } from './RejectOrderModal';
import { OrderItemExtras } from './OrderItemExtras';
import { PosPushBadge } from './PosPushBadge';
import { useRestaurantStore } from '../../store/useRestaurantStore';
import { ALL_LOCATIONS_ID } from '@/types/storeTypes';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

/**
 * 2026-12-04 (user request): prep time is a - / + stepper (was a 5/10/15/20 dropdown that had to be picked
 * before Accept). Starts at 20 min, 5-min steps, 5 to 60 min - the same range the accept API allows
 * (AcceptOrderRequestDTO @Min(5) @Max(60)).
 */
const PREP_DEFAULT_MIN = 20;
const PREP_STEP_MIN = 5;
const PREP_MIN_MIN = 5;
const PREP_MAX_MIN = 60;

interface ActiveOrderCardProps {
    order: Order;
    onAccept: (orderId: string, prepTime: number) => Promise<void> | void;
    onReject: (orderId: string, reason: string) => Promise<void> | void;
}

export const ActiveOrderCard = ({ order, onAccept, onReject }: ActiveOrderCardProps) => {
    const selectedAddressId = useRestaurantStore(state => state.selectedAddressId);
    const addresses = useRestaurantStore(state => state.addresses);
    const matchedAddress = addresses.find(addr => addr.id === order.restroId);
    const { t } = useTranslation();
    const [prepTime, setPrepTime] = useState<number>(PREP_DEFAULT_MIN);
    const changePrep = (delta: number) =>
        setPrepTime(p => Math.min(PREP_MAX_MIN, Math.max(PREP_MIN_MIN, p + delta)));
    const [isProcessing, setIsProcessing] = useState(false);
    const [isRejectModalOpen, setIsRejectModalOpen] = useState(false);
    // 2026-11-16: the accept window is the server's (acceptBy, from settings; 10 min by default). The
    // countdown runs to it, and at zero the card only stops accepting: the server cancels the order as
    // "not responded" and the stream removes it. The old client-side auto-reject was removed - it would
    // have recorded a restaurant rejection for an order the restaurant never saw in time.
    const DEFAULT_WINDOW_MS = 10 * 60 * 1000;
    const deadline = order.acceptBy ?? order.createdAt + DEFAULT_WINDOW_MS;
    const INITIAL_TIME = Math.max(1, Math.round((deadline - order.createdAt) / 1000));

    const calculateTimeLeft = () => Math.max(0, Math.floor((deadline - Date.now()) / 1000));

    const [timeLeft, setTimeLeft] = useState(calculateTimeLeft());
    const isExpired = timeLeft <= 0;

    useEffect(() => {
        setTimeLeft(calculateTimeLeft());
        const timer = setInterval(() => setTimeLeft(calculateTimeLeft()), 1000);
        return () => clearInterval(timer);
    }, [deadline]);

    const handleAccept = async () => {
        if (prepTime) {
            setIsProcessing(true);
            try {
                await onAccept(order.id, prepTime);
            } catch (error) {
                console.error("Failed to accept order:", error);
            } finally {
                setIsProcessing(false);
            }
        }
    };

    const handleRejectClick = () => {
        setIsRejectModalOpen(true);
    };

    const handleConfirmReject = async (reason: string) => {
        setIsRejectModalOpen(false);
        setIsProcessing(true);
        try {
            await onReject(order.id, reason);
        } catch (error) {
            console.error("Failed to reject order:", error);
        } finally {
            setIsProcessing(false);
        }
    };

    const formatTime = (seconds: number) => {
        const mins = Math.floor(seconds / 60);
        const secs = seconds % 60;
        return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    };

    const progressPercentage = (timeLeft / INITIAL_TIME) * 100;

    const getRelativeTime = () => {
        const elapsedSeconds = INITIAL_TIME - timeLeft;
        const minsElapsed = Math.floor(elapsedSeconds / 60);

        if (minsElapsed === 0) return t('dashboard.orders.card.justNow');
        return t('dashboard.orders.card.minsAgo', { count: minsElapsed });
    };

    const isUrgent = timeLeft <= 60;

    return (
        <div className={`bg-white dark:bg-slate-900 rounded-2xl border ${isUrgent ? 'border-red-500 animate-urgent' : 'border-slate-100 dark:border-slate-800'} shadow-sm hover:shadow-md transition-all overflow-hidden flex flex-col md:flex-row min-h-[300px]`}>
            {/* 1st Column: Order Info & Customer Summary (25% width) */}
            <div className={`w-full md:w-[25%] border-r ${isUrgent ? 'border-red-100 dark:border-red-900/30' : 'border-slate-100 dark:border-slate-800'} p-5 flex flex-col bg-slate-50/30 dark:bg-slate-800/10`}>
                {/* 1.1 Top: Order ID & Time */}
                <div className="mb-6">
                    {selectedAddressId === ALL_LOCATIONS_ID && matchedAddress && (
                        <div className="flex items-center gap-1.5 mb-2 px-1.5 py-0.5 rounded border border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-800 w-fit shadow-sm">
                            <Store className="w-3 h-3 text-slate-400" />
                            <div className="text-[9px] font-black text-slate-600 dark:text-slate-300 uppercase tracking-wide leading-none">
                                {matchedAddress.label}
                            </div>
                        </div>
                    )}
                    <div className="flex items-center gap-2 mb-1">
                        <span className="text-3xl font-black text-slate-900 dark:text-white tracking-tighter">
                            {order.id}
                        </span>
                        {(Date.now() - order.createdAt) < 5 * 60 * 1000 && (
                            <span className="px-2 py-0.5 bg-[#ff9f43] text-white text-[10px] font-black rounded-md shadow-md shadow-orange-200 dark:shadow-none uppercase tracking-wider">
                                {t('dashboard.orders.card.new')}
                            </span>
                        )}
                        <PosPushBadge status={order.posPush} />
                    </div>
                    <div className={`flex items-center gap-1.5 ${isUrgent ? 'text-red-600 dark:text-red-400' : 'text-slate-500 dark:text-slate-400'} text-[11px] font-bold`}>
                        <Clock className={`w-3.5 h-3.5 stroke-[2px] ${isUrgent ? 'animate-pulse' : ''}`} />
                        <span>{getRelativeTime()} ({new Date(order.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})</span>
                    </div>
                </div>

                {/* 1.2 Middle: Customer Details */}
                <div className="flex flex-col items-start gap-4 hover:bg-slate-50/50 dark:hover:bg-slate-800/20 p-3 rounded-xl transition-all -mx-3 mb-6">
                    <div className="flex items-center justify-between w-full gap-4">
                        <h4 className="text-xl font-black text-slate-900 dark:text-white leading-tight tracking-tight">{order.customer.name}</h4>
                        {order.customer.totalOrders && order.customer.totalOrders > 1 ? (
                            <span className="shrink-0 px-2.5 py-1 bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400 text-[10px] font-black uppercase rounded-lg border border-emerald-100 dark:border-emerald-500/20 shadow-sm">
                                {t('dashboard.orders.card.orderedTimes', { count: order.customer.totalOrders })}
                            </span>
                        ) : (
                            <span className="shrink-0 px-2.5 py-1 bg-indigo-50 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-400 text-[10px] font-black uppercase rounded-lg border border-indigo-100 dark:border-indigo-500/20 shadow-sm">
                                {t('dashboard.orders.card.newCustomer')}
                            </span>
                        )}
                    </div>

                    {/* 2026-11-16: address and distance only when the backend sends them (hidden after pickup). */}
                    {(order.deliveryAddress || order.distanceFromRestroToCustomer > 0) && (
                        <div className="flex items-start gap-2.5 text-slate-500 dark:text-slate-400">
                            <MapPin className={`w-4 h-4 mt-0.5 shrink-0 ${isUrgent ? 'text-red-500' : 'text-orange-600'}`} />
                            <div className="flex flex-col gap-1">
                                {order.distanceFromRestroToCustomer > 0 && (
                                    <span className="text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest leading-none">{order.distanceFromRestroToCustomer} {t('dashboard.orders.card.distanceUnit') || 'km'}</span>
                                )}
                                {order.deliveryAddress && (
                                    <span className="text-[13px] font-bold text-slate-900 dark:text-slate-200 leading-snug line-clamp-2">{order.deliveryAddress}</span>
                                )}
                            </div>
                        </div>
                    )}
                </div>

                {/* 1.3 Bottom: Phone (2026-11-16: only when sent; the call button now dials it) */}
                {order.customer.phone && (
                    <div className="mt-auto pt-5 border-t border-dashed border-slate-200 dark:border-slate-800">
                        <div className="flex items-center justify-between group">
                            <div>
                                <p className="text-[8px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest leading-none mb-1.5">{t('dashboard.orders.card.mobile')}</p>
                                <p className="font-bold text-slate-900 dark:text-white text-[14px] font-mono leading-none">{order.customer.phone}</p>
                            </div>
                            <a href={`tel:${order.customer.phone}`} aria-label={t('dashboard.orders.card.call')} className="p-2 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 group-hover:bg-emerald-50 dark:group-hover:bg-emerald-500/10 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-all">
                                <Phone className="w-4 h-4" />
                            </a>
                        </div>
                    </div>
                )}
            </div>

            {/* 2nd Column: Order Details (45% width) */}
            <div className={`w-full md:w-[45%] p-5 flex flex-col border-r ${isUrgent ? 'border-red-100 dark:border-red-900/30' : 'border-slate-100 dark:border-slate-800'}`}>
                <div className="flex items-center gap-2 mb-4 pb-3 border-b border-dashed border-slate-100 dark:border-slate-800">
                    <Utensils className="w-4 h-4 text-slate-400" />
                    <h3 className="text-xs font-black text-slate-400 uppercase tracking-[0.2em]">
                        {t('dashboard.orders.card.orderItems') || 'Order Items'}
                    </h3>
                </div>

                {/* Items List */}
                <div className={`space-y-2.5 flex-1 py-3 border-y border-dashed ${isUrgent ? 'border-red-200 dark:border-red-900/50' : 'border-slate-200 dark:border-slate-800'} overflow-y-auto max-h-[120px] scrollbar-thin scrollbar-thumb-slate-200 dark:scrollbar-thumb-slate-800 scrollbar-track-transparent pr-2`}>
                    {order.items.map((item, idx) => (
                        <div key={idx} className="flex justify-between items-start group">
                            <div className="flex gap-3">
                                {/* Item Type Indicator */}
                                <div className="mt-1 flex-shrink-0">
                                    {item.itemType && (
                                        <div className={`w-3.5 h-3.5 border-2 rounded-sm flex items-center justify-center ${item.itemType === 'veg' ? 'border-emerald-500' :
                                            item.itemType === 'egg' ? 'border-amber-500' : 'border-rose-600'
                                            }`}>
                                            <div className={`w-1.5 h-1.5 rounded-full ${item.itemType === 'veg' ? 'bg-emerald-500' :
                                                item.itemType === 'egg' ? 'bg-amber-500' : 'bg-rose-600'
                                                }`} />
                                        </div>
                                    )}
                                </div>

                                <div className="flex flex-col gap-0.5">
                                    <div className="flex items-center gap-2">
                                        <p className="font-bold text-slate-900 dark:text-white text-xl leading-tight">{item.name}</p>
                                        {/* 2026-12-04 (user request): quantity right after the name as "x2" (was a "2x" badge
                                            before it); the price stays on the far right. */}
                                        <span className={`px-1.5 py-0.5 flex items-center justify-center ${isUrgent ? 'bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-400' : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'} rounded font-black text-md shrink-0`}>
                                            x{item.quantity}
                                        </span>
                                    </div>

                                    {item.description && (
                                        <p className="text-[10px] text-slate-500 dark:text-slate-400 line-clamp-1 group-hover:line-clamp-none transition-all cursor-help">
                                            {item.description}
                                        </p>
                                    )}

                                    {item.variant && (
                                        <p className="text-[9px] text-slate-400 dark:text-slate-500 font-medium">{item.variant}</p>
                                    )}
                                    <OrderItemExtras item={item} />
                                </div>
                            </div>
                            <span className="font-bold text-slate-900 dark:text-white text-xl font-mono shrink-0">₹{item.price}</span>
                        </div>
                    ))}
                </div>

                {/* Instructions */}
                {order.restaurantInstructions && (
                    <div className={`mt-3 ${isUrgent ? 'bg-red-50/50 dark:bg-red-950/20 border-red-100 dark:border-red-900/30' : 'bg-orange-50/50 dark:bg-orange-950/20 border-orange-100 dark:border-orange-900/30'} border rounded-xl p-3 flex gap-2.5 shadow-sm`}>
                        <Utensils className={`w-4 h-4 ${isUrgent ? 'text-red-600 dark:text-red-400' : 'text-orange-600 dark:text-orange-400'} flex-shrink-0 mt-0.5`} />
                        <div>
                            <p className={`text-[11px] font-medium ${isUrgent ? 'text-red-900 dark:text-red-200' : 'text-orange-900 dark:text-orange-200'} italic leading-snug`}>
                                "{order.restaurantInstructions}"
                            </p>
                        </div>
                    </div>
                )}

                {/* Bottom Amount Section */}
                <div className="mt-auto pt-4 border-t border-dashed border-slate-200 dark:border-slate-800">
                    <div className="flex items-center justify-between w-full">
                        <div className="flex items-center gap-3">
                            {/* 2026-12-04 (user request): the offer is no longer a row in the item list. With an offer,
                                hovering (or focusing) "Total Bill" shows it with the amount; without one there is no
                                tooltip. The label itself looks the same either way. */}
                            {order.discountAmount ? (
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
                            ) : (
                                <div className="relative">
                                    <TotalBillLabel />
                                </div>
                            )}

                            <div className={`px-2 py-0.5 rounded-md border text-[10px] font-black uppercase tracking-wider ${order.paymentMethod === 'PAID'
                                ? 'bg-emerald-50/50 border-emerald-500/30 text-emerald-600 dark:bg-emerald-500/10 dark:border-emerald-500/40 dark:text-emerald-400'
                                : 'bg-orange-50/50 border-orange-500/30 text-orange-600 dark:bg-orange-500/10 dark:border-orange-500/40 dark:text-orange-400'
                                }`}>
                                {order.paymentMethod === 'PAID' ? t('dashboard.orders.card.paid') : t('dashboard.orders.card.cod')}
                            </div>
                        </div>

                        <div className="text-right flex flex-col items-end">
                            <p className="text-2xl font-black text-slate-900 dark:text-white tracking-tighter tabular-nums">
                                ₹{order.amount.toFixed(2)}
                            </p>
                        </div>
                    </div>
                </div>
            </div>

            {/* 3rd Column: Actions (30% width) */}
            <div className={`w-full md:w-[30%] ${isUrgent ? 'bg-red-50/10 dark:bg-red-900/5' : 'bg-slate-50/30 dark:bg-slate-800/10'} p-5 flex flex-col justify-between`}>
                <div className="space-y-4 flex-1">
                    {/* 2026-11-16: gift message input removed - the accept API takes no message (not in v1). */}
                    <div className="grid grid-cols-1">
                        <div>
                            <label className="text-[11px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-1.5 block">
                                {t('dashboard.orders.card.prepTime')}
                            </label>
                            <div className="flex items-center gap-2">
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    disabled={isProcessing || prepTime <= PREP_MIN_MIN}
                                    onClick={() => changePrep(-PREP_STEP_MIN)}
                                    className="shrink-0 h-9 gap-1 px-2.5 text-xs font-bold dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                                >
                                    <Minus className="w-4 h-4" />
                                    {t('dashboard.orders.card.prepLess', { count: PREP_STEP_MIN })}
                                </Button>
                                <div
                                    aria-live="polite"
                                    className="flex-1 flex items-center justify-center gap-1.5 h-9 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm font-black text-slate-900 dark:text-white tabular-nums"
                                >
                                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                                    {t('dashboard.orders.card.mins', { count: prepTime })}
                                </div>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    disabled={isProcessing || prepTime >= PREP_MAX_MIN}
                                    onClick={() => changePrep(PREP_STEP_MIN)}
                                    className="shrink-0 h-9 gap-1 px-2.5 text-xs font-bold dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                                >
                                    <Plus className="w-4 h-4" />
                                    {t('dashboard.orders.card.prepMore', { count: PREP_STEP_MIN })}
                                </Button>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="space-y-2.5 mt-4">
                    <button
                        onClick={handleAccept}
                        disabled={!prepTime || isProcessing || isExpired}
                        className={`group relative w-full overflow-hidden py-3 rounded-xl font-black text-xl tracking-tight transition-all active:scale-[0.98] flex items-center justify-center gap-3 shadow-lg ${prepTime && !isProcessing && !isExpired
                            ? (isUrgent ? 'bg-red-600 text-white' : 'bg-[#0f172a] text-white')
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-600 cursor-not-allowed shadow-none'
                            }`}
                    >
                        {/* Progress Bar Background Overlay */}
                        {prepTime && !isProcessing && (
                            <div
                                className={`absolute inset-y-0 left-0 ${isUrgent ? 'bg-red-700' : 'bg-[#2b3e5d]'} transition-all duration-1000 ease-linear`}
                                style={{ width: `${progressPercentage}%` }}
                            />
                        )}

                        <span className="relative z-10 flex items-center gap-2">
                            {isProcessing ? (
                                <>
                                    <Loader2 className="w-5 h-5 animate-spin" />
                                    <span>{t('dashboard.orders.card.processing') || 'Processing...'}</span>
                                </>
                            ) : isExpired ? (
                                // Server cancels it now; the stream will move it to Completed.
                                t('dashboard.orders.card.acceptWindowClosed', 'Time to accept is over')
                            ) : (
                                t('dashboard.orders.card.accept')
                            )}
                        </span>

                        {!isProcessing && (
                            <span className={`relative z-10 ${isUrgent ? 'bg-white/20' : 'bg-white/10'} px-2.5 py-1 rounded-md text-xs font-bold backdrop-blur-sm border border-white/5 dark:text-slate-100 ${isUrgent ? 'animate-pulse' : ''}`}>
                                {formatTime(timeLeft)}
                            </span>
                        )}
                    </button>
                    <button
                        onClick={handleRejectClick}
                        disabled={isProcessing}
                        className={`w-full bg-transparent border ${isUrgent ? 'border-red-100 dark:border-red-900/30 text-red-400' : 'border-slate-100 dark:border-slate-800 text-slate-400 dark:text-slate-500'} py-2.5 rounded-lg font-black text-[9px] hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-all uppercase tracking-widest flex items-center justify-center gap-2 disabled:opacity-50`}
                    >
                        {isProcessing ? <Loader2 className="w-3 h-3 animate-spin" /> : t('dashboard.orders.card.reject')}
                    </button>
                </div>
            </div>

            <RejectOrderModal
                isOpen={isRejectModalOpen}
                onClose={() => setIsRejectModalOpen(false)}
                onConfirm={handleConfirmReject}
                isProcessing={isProcessing}
                order={order}
            />
        </div>
    );
};

/** The "Total Bill" label with its dashed underline - same with or without the offer tooltip (2026-12-04). */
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
