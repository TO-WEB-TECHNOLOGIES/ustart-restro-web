import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { SUPPORT_EMAIL, SUPPORT_PHONE_DISPLAY, SUPPORT_PHONE_TEL } from "@/utils/supportContact";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";

/**
 * 2026-12-18 (user decision 4, backend brand-activation.md "POS brands"): shown when a POS brand presses "Activate
 * Brand" and the backend answers WAITING_FOR_ACTIVATION. It lists only the partner's own steps - contact UStart,
 * reply to the approval email, allow up to 3 working days - and otherwise just asks them to wait. UStart's and the
 * POS's internal steps are never described. The partner stays on Complete Setup; the dashboard stays locked.
 * 2026-12-19 (user decision U5): the "Contact UStart" step shows the same email / phone as the Help Center page
 * (shared utils/supportContact).
 */
const STEP_KEYS = ["contactUstart", "replyEmail", "allowDays"] as const;

export const PosActivationDialog = ({ open, onClose }: { open: boolean; onClose: () => void }) => {
  const { t } = useTranslation();
  const k = "onboarding.restaurant.complete.posActivation.";
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
      <DialogContent className="sm:max-w-md rounded-[28px] p-6 sm:p-8 gap-5 bg-white dark:bg-slate-900 border-slate-100 dark:border-slate-800">
        <DialogTitle className="text-xl font-bold text-[#1a2b4b] dark:text-white">{t(`${k}title`)}</DialogTitle>
        <ol className="list-decimal pl-5 space-y-2 text-sm font-medium text-slate-700 dark:text-slate-200">
          {STEP_KEYS.map((key) => (
            <li key={key}>
              {t(`${k}steps.${key}`)}
              {key === "contactUstart" && (
                <span className="mt-1 flex flex-col font-semibold">
                  <a href={`mailto:${SUPPORT_EMAIL}`} className="hover:text-secondary-orange transition-colors">{SUPPORT_EMAIL}</a>
                  <a href={`tel:${SUPPORT_PHONE_TEL}`} className="hover:text-secondary-orange transition-colors">{SUPPORT_PHONE_DISPLAY}</a>
                </span>
              )}
            </li>
          ))}
        </ol>
        <DialogDescription className="text-sm text-slate-500 dark:text-slate-400">{t(`${k}wait`)}</DialogDescription>
        <DialogFooter>
          <Button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto h-11 px-8 rounded-xl bg-slate-900 hover:bg-black text-white dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
          >
            {t(`${k}ok`)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
