import { useState } from "react";
import { useTranslation } from "react-i18next";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePosMenu } from "../../hooks/usePosMenu";
import { PosMenuSyncDialog, posSyncLabel } from "./PosMenuSyncDialog";

/**
 * 2026-12-12 (backend ARCHITECTURE_REVIEW M56, user rule "same UI, no extra texts or tips"): the one line a
 * POS-managed menu shows in place of the review / submit actions - provider, last sync, and an action.
 * 2026-12-18 (user decision 8, review RW-3/RW-4/RW-12): the action is "Sync", which opens PosMenuSyncDialog (press
 * the POS portal's sync button + reload status) - the old Refresh queued a pull, which no longer exists. Status text
 * comes from the shared posSyncState mapping (every failed status reads "Sync failed"); times are shown in IST.
 * The button needs an outlet (outlet view only).
 */
export const PosMenuSyncLine = () => {
  const { t, i18n } = useTranslation();
  const { restroId, info, syncState } = usePosMenu();
  const [dialogOpen, setDialogOpen] = useState(false);

  if (!info?.menuManagedBy) return null;

  const failed = syncState === "failed";

  return (
    <div className="flex items-center gap-2 md:gap-4 ml-4 shrink-0 py-2 text-xs md:text-sm">
      <span className="font-bold text-slate-700 dark:text-slate-200 truncate">{info.menuManagedBy}</span>
      <span
        className={`truncate ${failed ? "text-red-500 dark:text-red-400" : "text-slate-500 dark:text-slate-400"}`}
      >
        {posSyncLabel(t, i18n.language, info, syncState)}
      </span>
      {restroId && (
        <>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setDialogOpen(true)}
            className="rounded-xl gap-2 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            {t("dashboard.menuEditor.pos.sync")}
          </Button>
          <PosMenuSyncDialog open={dialogOpen} onOpenChange={setDialogOpen} />
        </>
      )}
    </div>
  );
};
