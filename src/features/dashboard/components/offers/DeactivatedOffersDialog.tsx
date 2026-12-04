import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { Store, TicketX } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import { useDeactivatedOffersStore } from "../../store/useDeactivatedOffersStore";

/**
 * 2026-12-04 (user decision): shown right after deleting a dish or category (or removing a variant) when the
 * backend switched off offers that used it. Lists them (code, name, outlet) and links to My Offers, where
 * each one says its dishes must be changed before it can be turned on again. Same look as EndOfferDialog.
 * Mounted once in DashboardLayout; opens whenever useDeactivatedOffersStore has offers.
 */
export const DeactivatedOffersDialog = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const offers = useDeactivatedOffersStore((s) => s.offers);
  const close = useDeactivatedOffersStore((s) => s.close);
  const k = "dashboard.offers.deactivatedDialog.";

  return (
    <Dialog open={offers.length > 0} onOpenChange={(open) => { if (!open) close(); }}>
      <DialogContent className="sm:max-w-md rounded-[28px] p-8 gap-6 bg-white dark:bg-slate-900 border-slate-100 dark:border-slate-800">
        <div className="space-y-2">
          <DialogTitle className="text-xl font-bold text-[#1a2b4b] dark:text-white">
            {t(`${k}title`, { count: offers.length })}
          </DialogTitle>
          <DialogDescription className="text-sm font-medium text-slate-500 dark:text-slate-400 leading-relaxed">
            {t(`${k}description`)}
          </DialogDescription>
        </div>

        <ul className="space-y-2 max-h-64 overflow-y-auto">
          {offers.map((offer) => (
            <li
              key={offer.offerId}
              className="flex items-start gap-3 rounded-xl border border-amber-200 dark:border-amber-500/20 bg-amber-50 dark:bg-amber-500/10 px-4 py-3"
            >
              <TicketX className="w-4 h-4 mt-0.5 shrink-0 text-amber-700 dark:text-amber-400" />
              <div className="min-w-0">
                <p className="text-sm font-extrabold text-[#1a2b4b] dark:text-white break-all">{offer.promoCode}</p>
                <p className="text-xs font-medium text-slate-600 dark:text-slate-300">{offer.offerName}</p>
                <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <Store className="w-3 h-3" />
                  {offer.restroName}
                </p>
              </div>
            </li>
          ))}
        </ul>

        <DialogFooter className="flex-col sm:flex-row gap-3">
          <button
            type="button"
            onClick={close}
            className="flex-1 h-12 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-bold text-[#1a2b4b] dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            {t(`${k}close`)}
          </button>
          <button
            type="button"
            onClick={() => { close(); navigate("/dashboard/offers"); }}
            className="flex-1 h-12 rounded-xl bg-secondary-orange hover:bg-orange-500 text-white text-sm font-bold transition-colors"
          >
            {t(`${k}goToOffers`)}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
