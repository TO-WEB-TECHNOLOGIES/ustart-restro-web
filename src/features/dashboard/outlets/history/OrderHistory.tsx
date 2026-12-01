import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Loader2, Search } from 'lucide-react';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useAuth } from '@/context/AuthContext';
import { ORDER_HISTORY_KEY, ordersApi, type OrderHistoryRow, type OrderOutcome } from '../../api/ordersApi';
import { useSelectedOutlet } from '../../hooks/useOrdersData';
import { OrderItemsModal } from '../../components/orders/OrderItemsModal';
import type { Order } from '@/types/dashboardTypes';

/**
 * 2026-12-01 (user request): the partner dashboard's Order History (/dashboard/history, sidebar "Order
 * History"). Ended orders of the outlet chosen in the header (or all outlets), from the backend's
 * GET /api/v1/restro/orders/history:
 * - date range (IST days, default last 7, max 90 - the backend enforces it), outcome tabs, search by order
 *   id, 10-digit mobile or customer name;
 * - totals for the whole range and outlet (not narrowed by the outcome tab or the search);
 * - "View items" reuses the live board's OrderItemsModal.
 * Read-only, so it's plain TanStack Query (cached per filter set; removed on logout - it holds customer names).
 */

const PAGE_SIZE = 20;
const MAX_RANGE_DAYS = 90;
const OUTCOMES: OrderOutcome[] = ['ALL', 'COMPLETED', 'REJECTED', 'CANCELLED', 'NOT_ACCEPTED'];

/** yyyy-MM-dd of a Date in the browser's local day (the partner is in India, like the backend's IST). */
const isoDay = (d: Date) => {
    const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 10);
};
const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1;

const OUTCOME_STYLE: Record<Exclude<OrderOutcome, 'ALL'>, string> = {
    COMPLETED: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900',
    REJECTED: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-900',
    CANCELLED: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900',
    NOT_ACCEPTED: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
};

export const OrderHistory = () => {
    const { t, i18n } = useTranslation();
    const { user } = useAuth();
    const { restroId } = useSelectedOutlet();
    const today = isoDay(new Date());
    const [from, setFrom] = useState(isoDay(new Date(Date.now() - 6 * 86400000)));
    const [to, setTo] = useState(today);
    const [outcome, setOutcome] = useState<OrderOutcome>('ALL');
    const [search, setSearch] = useState('');
    const [q, setQ] = useState('');
    const [page, setPage] = useState(0);
    const [selected, setSelected] = useState<Order | null>(null);

    // Search as you type, debounced; a new search starts at page 1.
    useEffect(() => {
        const handle = setTimeout(() => {
            setQ(search.trim());
            setPage(0);
        }, 400);
        return () => clearTimeout(handle);
    }, [search]);

    const rangeValid = from <= to && daysBetween(from, to) <= MAX_RANGE_DAYS;
    const { data, isLoading, isFetching, isError } = useQuery({
        queryKey: [ORDER_HISTORY_KEY, restroId ?? 'all', from, to, outcome, q, page],
        queryFn: () => ordersApi.history({ restroId, from, to, outcome, q, page, size: PAGE_SIZE }),
        // Brand-scoped API: an account still under review has no brand and would get 403.
        enabled: Boolean(user?.brandId) && rangeValid,
        placeholderData: keepPreviousData,
    });

    const money = (value: number) =>
        new Intl.NumberFormat(i18n.language === 'hi' ? 'hi-IN' : 'en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 })
            .format(value ?? 0);
    const when = (ms: number) =>
        new Intl.DateTimeFormat(i18n.language === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
            .format(ms);
    const changeFilter = (apply: () => void) => {
        apply();
        setPage(0);
    };

    const summary = data?.summary;
    const stats = summary ? [
        { label: t('dashboard.history.summary.orders'), value: String(summary.orders) },
        { label: t('dashboard.history.summary.completed'), value: String(summary.completed) },
        { label: t('dashboard.history.summary.completedValue'), value: money(summary.completedOrderValue) },
        { label: t('dashboard.history.summary.rejected'), value: String(summary.rejected) },
        { label: t('dashboard.history.summary.cancelled'), value: String(summary.cancelled) },
        { label: t('dashboard.history.summary.notAccepted'), value: String(summary.notAccepted) },
    ] : [];

    return (
        <div className="flex-1 min-h-[calc(100vh-64px)] bg-[#fdfbf7] dark:bg-slate-950 p-4 md:p-6 transition-colors duration-300">
            <div className="w-full max-w-[1600px] space-y-6">
                {/* Filters: dates + search on one row, outcome tabs below (same pill tabs as Offers). */}
                <div className="flex flex-col lg:flex-row lg:items-end gap-4">
                    <label className="flex flex-col gap-1 text-sm font-medium text-slate-700 dark:text-slate-300">
                        {t('dashboard.history.from')}
                        <Input type="date" value={from} max={to} onChange={(e) => changeFilter(() => setFrom(e.target.value))}
                            className="w-44 bg-white dark:bg-slate-900" />
                    </label>
                    <label className="flex flex-col gap-1 text-sm font-medium text-slate-700 dark:text-slate-300">
                        {t('dashboard.history.to')}
                        <Input type="date" value={to} min={from} max={today} onChange={(e) => changeFilter(() => setTo(e.target.value))}
                            className="w-44 bg-white dark:bg-slate-900" />
                    </label>
                    <div className="relative flex-1 max-w-md">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 dark:text-slate-500" />
                        <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('dashboard.history.searchPlaceholder')}
                            aria-label={t('dashboard.history.searchPlaceholder')} className="pl-9 bg-white dark:bg-slate-900" />
                    </div>
                </div>
                {!rangeValid && (
                    <p role="alert" className="text-sm text-red-600 dark:text-red-400">{t('dashboard.history.rangeError', { days: MAX_RANGE_DAYS })}</p>
                )}

                <Tabs value={outcome} onValueChange={(value) => changeFilter(() => setOutcome(value as OrderOutcome))}>
                    <TabsList className="bg-slate-100/50 dark:bg-slate-800/50 p-1 h-auto inline-flex flex-wrap gap-1 rounded-full border border-slate-200 dark:border-slate-700">
                        {OUTCOMES.map((o) => (
                            <TabsTrigger key={o} value={o}
                                className="rounded-full px-5 py-2 font-bold text-sm transition-all data-[state=active]:bg-slate-900 data-[state=active]:text-white dark:data-[state=active]:bg-white dark:data-[state=active]:text-slate-900 data-[state=active]:shadow-md">
                                {t(`dashboard.history.outcomes.${o}`)}
                            </TabsTrigger>
                        ))}
                    </TabsList>
                </Tabs>

                {stats.length > 0 && (
                    <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
                        {stats.map((s) => (
                            <Card key={s.label} className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
                                <CardContent className="p-4">
                                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{s.label}</div>
                                    <div className="text-xl font-bold text-slate-900 dark:text-slate-100 mt-1">{s.value}</div>
                                </CardContent>
                            </Card>
                        ))}
                    </div>
                )}

                {isLoading ? (
                    <div className="flex items-center justify-center py-16 text-slate-400 dark:text-slate-500">
                        <Loader2 className="w-6 h-6 animate-spin mr-2" /> {t('dashboard.history.loading')}
                    </div>
                ) : isError ? (
                    <p role="alert" className="py-10 text-center text-red-600 dark:text-red-400">{t('dashboard.history.loadFailed')}</p>
                ) : !data || data.rows.length === 0 ? (
                    <div className="py-16 text-center">
                        <p className="font-semibold text-slate-700 dark:text-slate-300">{t('dashboard.history.emptyTitle')}</p>
                        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{t('dashboard.history.emptyBody')}</p>
                    </div>
                ) : (
                    <div className={`space-y-3 ${isFetching ? 'opacity-70' : ''}`}>
                        {data.rows.map(({ order, outcome: rowOutcome }: OrderHistoryRow) => (
                            <Card key={order.id} className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
                                <CardContent className="p-4 flex flex-col md:flex-row md:items-center gap-3 md:gap-6">
                                    <div className="min-w-[10rem]">
                                        <div className="font-bold text-slate-900 dark:text-slate-100">#{order.id}</div>
                                        <div className="text-xs text-slate-500 dark:text-slate-400">{when(order.createdAt)}</div>
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <div className="text-sm font-medium text-slate-800 dark:text-slate-200 truncate">{order.customer.name}</div>
                                        <div className="text-xs text-slate-500 dark:text-slate-400">
                                            {t('dashboard.history.itemCount', { count: order.items.reduce((n, i) => n + i.quantity, 0) })}
                                            {' · '}
                                            {order.paymentMethod === 'CASH_ON_DELIVERY' ? t('dashboard.history.cod') : t('dashboard.history.paidOnline')}
                                        </div>
                                        {order.rejectionReason && rowOutcome !== 'COMPLETED' && (
                                            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">{order.rejectionReason}</div>
                                        )}
                                    </div>
                                    <div className="font-bold text-slate-900 dark:text-slate-100">{money(order.amount)}</div>
                                    <span className={`inline-flex w-fit items-center rounded-full border px-3 py-1 text-xs font-semibold ${OUTCOME_STYLE[rowOutcome]}`}>
                                        {t(`dashboard.history.outcomes.${rowOutcome}`)}
                                    </span>
                                    <Button variant="outline" size="sm" onClick={() => setSelected(order)}>
                                        {t('dashboard.history.viewItems')}
                                    </Button>
                                </CardContent>
                            </Card>
                        ))}
                    </div>
                )}

                {data && data.totalItems > 0 && (
                    <div className="flex items-center justify-between text-sm text-slate-600 dark:text-slate-400">
                        <span>{t('dashboard.history.total', { count: data.totalItems })}</span>
                        <div className="flex items-center gap-2">
                            <Button variant="outline" size="sm" disabled={page === 0 || isFetching} onClick={() => setPage(page - 1)}
                                aria-label={t('dashboard.history.prev')}>
                                <ChevronLeft className="w-4 h-4" />
                            </Button>
                            <span>{t('dashboard.history.page', { page: page + 1 })}</span>
                            <Button variant="outline" size="sm" disabled={!data.hasMore || isFetching} onClick={() => setPage(page + 1)}
                                aria-label={t('dashboard.history.next')}>
                                <ChevronRight className="w-4 h-4" />
                            </Button>
                        </div>
                    </div>
                )}
            </div>

            <OrderItemsModal isOpen={!!selected} onClose={() => setSelected(null)} order={selected} />
        </div>
    );
};

