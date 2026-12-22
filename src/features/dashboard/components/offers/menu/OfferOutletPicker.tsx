import { useTranslation } from "react-i18next";
import { ChevronLeft, ChevronRight, Loader2, MapPin, Store } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAddressSearch } from "../../../hooks/useDashboardData";
import { useRestaurantStore } from "../../../store/useRestaurantStore";

/**
 * Asks which outlet's menu to open while the header is on "All Locations". The choice is the header's own
 * selection, so the page and the header can't show different outlets.
 */
export const OfferOutletPicker = () => {
  const { t } = useTranslation();
  const k = "dashboard.offers.offerMenu.outletRequired.";
  const setSelectedAddressId = useRestaurantStore((state) => state.setSelectedAddressId);
  const { results, page, setPage, totalPages, isLoading } = useAddressSearch();

  return (
    <div className="bg-white dark:bg-slate-900 rounded-[28px] border border-slate-100 dark:border-slate-800 py-10 px-6 flex flex-col items-center text-center gap-4">
      <div className="size-16 rounded-full bg-orange-50 dark:bg-orange-900/20 flex items-center justify-center text-secondary-orange">
        <Store className="w-8 h-8" />
      </div>
      <p className="text-lg font-bold text-[#1a2b4b] dark:text-white">{t(`${k}title`)}</p>
      <p className="text-sm text-slate-500 dark:text-slate-400 max-w-sm">{t(`${k}text`)}</p>

      <div className="w-full max-w-md space-y-2">
        {isLoading && results.length === 0 && (
          <Loader2 className="w-6 h-6 mx-auto animate-spin text-secondary-orange" aria-label={t("common.loading")} />
        )}
        {results.map((outlet) => (
          <Button
            key={outlet.id}
            variant="outline"
            disabled={isLoading}
            onClick={() => setSelectedAddressId(outlet.id)}
            className="w-full h-auto justify-start gap-3 rounded-xl px-4 py-3 text-left whitespace-normal border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-orange-50 dark:hover:bg-slate-800"
          >
            <MapPin className="w-4 h-4 shrink-0 text-secondary-orange" />
            <span className="min-w-0">
              <span className="block truncate text-sm font-bold text-[#1a2b4b] dark:text-white">{outlet.label}</span>
              <span className="block truncate text-xs font-normal text-slate-500 dark:text-slate-400">{outlet.address}</span>
            </span>
          </Button>
        ))}
        {totalPages > 1 && (
          <div className="flex items-center justify-center gap-3 pt-1 text-slate-500 dark:text-slate-400">
            <Button variant="ghost" size="icon" aria-label={t(`${k}previous`)} disabled={page === 1 || isLoading} onClick={() => setPage(page - 1)}>
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <span className="text-xs font-medium">{page} / {totalPages}</span>
            <Button variant="ghost" size="icon" aria-label={t(`${k}next`)} disabled={page === totalPages || isLoading} onClick={() => setPage(page + 1)}>
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        )}
      </div>
    </div>
  );
};
