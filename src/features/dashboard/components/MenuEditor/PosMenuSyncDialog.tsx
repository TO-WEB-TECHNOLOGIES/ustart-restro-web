import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { PosMenuSyncInfo } from "../../api/posMenuApi";
import { parseIst } from "../../api/orderMapper";
import { usePosMenu, type PosSyncState } from "../../hooks/usePosMenu";

/**
 * 2026-12-18 (user decision 8, review RW-3/RW-12): the menu page's "Sync" dialog. Menus are push-only - UStart
 * can't pull one - so the only thing the partner can do is press the menu sync button in their POS portal. The
 * dialog says that in one line, shows the last sync and re-reads GET /pos/menu/status ("Reload status"). It never
 * calls the deprecated POST /pos/menu/refresh. Outlet view only (PosMenuSyncLine shows the button with an outlet).
 */

/**
 * The sync line's / dialog's status text. lastMenuSyncAt is an IST local date-time with no offset
 * (pos-menu.md), so it is read as IST (parseIst) and shown in IST whatever the device's time zone (RW-12).
 */
export const posSyncLabel = (
  t: TFunction,
  language: string,
  info: PosMenuSyncInfo | undefined,
  state: PosSyncState,
): string => {
  if (state === "syncing") return t("dashboard.menuEditor.pos.syncing");
  if (state === "failed") return t("dashboard.menuEditor.pos.failed");
  const at = parseIst(info?.lastMenuSyncAt);
  if (at === undefined || Number.isNaN(at)) return t("dashboard.menuEditor.pos.notSynced");
  return t("dashboard.menuEditor.pos.synced", {
    time: new Date(at).toLocaleString(language, { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }),
  });
};

export const PosMenuSyncDialog = ({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) => {
  const { t, i18n } = useTranslation();
  const { info, syncState, refetch, isFetching } = usePosMenu();
  const failed = syncState === "failed";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md rounded-[28px] p-6 sm:p-8 gap-5 bg-white dark:bg-slate-900 border-slate-100 dark:border-slate-800">
        <DialogTitle className="text-xl font-bold text-[#1a2b4b] dark:text-white">
          {t("dashboard.menuEditor.pos.syncTitle")}
        </DialogTitle>
        <DialogDescription className="text-sm text-slate-600 dark:text-slate-300">
          {t("dashboard.menuEditor.pos.syncHint")}
        </DialogDescription>
        <div className="flex items-center justify-between gap-4">
          <span className={`text-sm font-medium ${failed ? "text-red-500 dark:text-red-400" : "text-slate-500 dark:text-slate-400"}`}>
            {posSyncLabel(t, i18n.language, info, syncState)}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void refetch()}
            disabled={isFetching}
            className="rounded-xl gap-2 shrink-0 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {isFetching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            {t("dashboard.menuEditor.pos.reloadStatus")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
