import { useTranslation } from "react-i18next";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

interface OutletPosReadOnlyProps {
  usesPos?: boolean;
  posProvider?: string | null;
}

/**
 * 2026-12-13 (user decision D3, backend ARCHITECTURE_REVIEW M55): the POS is set per brand (Brand Details → Change
 * POS), so outlet screens show it read-only - same row and labels as the old editable question. The backend ignores
 * usesPos / posProvider on an outlet edit; the outlet's merchant ID (PosMerchantIdField) is shown next to this as read-only text (2026-12-19, U1).
 * 2026-12-18 (review RW-13): labelled plainly "POS" (dashboard.outletInfo.fields.pos, as on the outlet detail page) -
 * the old onboarding question ("Will this outlet use its own POS...?") read as a per-outlet choice.
 */
export const OutletPosReadOnly = ({ usesPos, posProvider }: OutletPosReadOnlyProps) => {
  const { t } = useTranslation();
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 shadow-sm">
        <Label className="text-base font-bold dark:text-slate-200">
          {t("dashboard.outletInfo.fields.pos")}
        </Label>
        <Switch checked={!!usesPos} disabled aria-readonly />
      </div>
      {usesPos && posProvider && (
        <Input
          value={posProvider}
          readOnly
          disabled
          aria-label={t("dashboard.outletInfo.fields.pos")}
          className="rounded-xl dark:bg-slate-900 dark:border-slate-700 dark:text-slate-200"
        />
      )}
    </div>
  );
};
