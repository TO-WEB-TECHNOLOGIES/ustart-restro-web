import { useMemo } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { RequiredMark } from "@/components/ui/required-mark";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getErrorMessage } from "@/utils/error";
import type { PosProvider } from "@/types/onboardingTypes";
import { masterDataService } from "@/features/onboarding/api/masterData";
import { PosProviderSelect } from "@/features/onboarding/components/common/PosProviderSelect";
import { PosMerchantIdField } from "@/features/onboarding/components/common/PosMerchantIdField";
import {
  findPosProvider,
  isPosMerchantIdInvalidError,
  isPosMerchantIdMissing,
  posMerchantIdLabel,
  POS_MERCHANT_ID_REQUIRED_KEY,
} from "@/features/onboarding/utils/posMerchantId";
import type { BrandPos, BrandPosUpdate } from "../../api/outletInfoApi";
import { useBrandPos, useSaveBrandPos } from "../../hooks/useOutletInfo";

/**
 * 2026-12-12 (Change POS, user request): change the brand's POS from Brand Details (brand-level
 * logins only). Uses POS yes/no, then a listed provider or a custom name (the onboarding picker),
 * saved in one request (PUT /api/v1/brands/pos). Only fields, labels, required marks and errors (user: no extra text).
 * 2026-12-18 (review RW-10, user decision 9): the POS's restaurant IDs (posStoreRef) are never shown or sent: the
 * backend refuses a partner PUT carrying one (400 POS_STORE_REF_NOT_ALLOWED). Footer buttons are shadcn Button (RW-15).
 * 2026-12-19 (user decision Q1): the outlet-page merchant-ID editor was removed (the merchant ID is never editable
 * once entered), so this dialog collects it again: when the partner picks a provider that maps outlets
 * (requiresOutletRef) and it differs from the brand's current one, one required merchant-ID input per outlet is
 * shown and sent as `outlets: [{ restroId, posMerchantId }]`. Any other save sends no `outlets`.
 */
type PosValues = { usesPos: boolean; posProvider: string; outlets: Record<string, string> };

const createPosSchema = (t: TFunction) =>
  z
    .object({ usesPos: z.boolean(), posProvider: z.string(), outlets: z.record(z.string(), z.string()) })
    .superRefine((v, ctx) => {
      if (v.usesPos && !v.posProvider.trim()) {
        ctx.addIssue({ code: "custom", path: ["posProvider"], message: t("dashboard.outletInfo.brand.pos.providerRequired") });
      }
    });

export const BrandPosDialog = ({ onClose }: { onClose: () => void }) => {
  const { t } = useTranslation();
  const brandPos = useBrandPos(true);
  // Same query key as onboarding / the outlet form, so the list is shared from cache.
  const providers = useQuery({
    queryKey: ["posProviders"],
    queryFn: () => masterDataService.getPosProviders({ size: 50 }),
  });
  const loading = brandPos.isLoading || providers.isLoading;
  const failed = brandPos.isError || providers.isError;

  return (
    <Dialog open onOpenChange={(next) => { if (!next) onClose(); }}>
      <DialogContent
        aria-describedby={undefined}
        className="sm:max-w-lg rounded-[28px] p-6 sm:p-8 gap-6 bg-white dark:bg-slate-900 border-slate-100 dark:border-slate-800 max-h-[90vh] overflow-y-auto"
      >
        <DialogTitle className="text-xl font-bold text-[#1a2b4b] dark:text-white">
          {t("dashboard.outletInfo.brand.pos.title")}
        </DialogTitle>
        {loading ? (
          <div className="py-8 flex justify-center"><Loader2 className="w-6 h-6 text-secondary-orange animate-spin" /></div>
        ) : failed || !brandPos.data ? (
          <p className="text-sm text-red-500 dark:text-red-400">
            {getErrorMessage(brandPos.error ?? providers.error ?? {}, t("dashboard.outletInfo.brand.pos.loadFailed"))}
          </p>
        ) : (
          <BrandPosForm pos={brandPos.data} providers={providers.data?.content ?? []} onClose={onClose} />
        )}
      </DialogContent>
    </Dialog>
  );
};

/** Mounted once the data is loaded, so the form's defaults are read once. */
const BrandPosForm = ({ pos, providers, onClose }: { pos: BrandPos; providers: PosProvider[]; onClose: () => void }) => {
  const { t } = useTranslation();
  const k = "dashboard.outletInfo.brand.pos.";
  const save = useSaveBrandPos();
  const schema = useMemo(() => createPosSchema(t), [t]);
  const providerOptions = useMemo(
    () => providers.map((p) => ({ value: p.posProviderName, label: p.posProviderName })),
    [providers],
  );
  const { control, handleSubmit, setValue, setError, watch, formState: { errors } } = useForm<PosValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      usesPos: pos.usesPos,
      posProvider: pos.usesPos ? pos.posProvider ?? "" : "",
      outlets: {},
    },
  });
  const usesPos = watch("usesPos");
  const posProvider = watch("posProvider");
  // 2026-12-19 (Q1): merchant IDs are asked only when switching to a provider that maps outlets.
  const selected = usesPos ? findPosProvider(providers, { name: posProvider }) : undefined;
  const needsMerchantIds = !!selected?.requiresOutletRef && selected.posProviderId !== pos.posProviderId;
  const merchantLabel = posMerchantIdLabel(selected, t);

  const submit = async (values: PosValues) => {
    const name = values.posProvider.trim();
    const listed = values.usesPos ? findPosProvider(providers, { name }) : undefined;
    const update: BrandPosUpdate = { usesPos: values.usesPos };
    if (needsMerchantIds) {
      // Same rule as onboarding: trimmed + required (max 64 is the input's maxLength).
      const missing = pos.outlets.filter((o) => isPosMerchantIdMissing({ posMerchantId: values.outlets[o.restroId], posMerchantIdRequired: true }));
      if (missing.length) {
        missing.forEach((o) => setError(`outlets.${o.restroId}`, { message: POS_MERCHANT_ID_REQUIRED_KEY }));
        return;
      }
      update.outlets = pos.outlets.map((o) => ({ restroId: o.restroId, posMerchantId: values.outlets[o.restroId].trim() }));
    }
    if (values.usesPos) {
      if (listed) update.posProviderId = listed.posProviderId;
      else update.posProviderName = name;
    }
    try {
      await save.mutateAsync(update);
      toast.success(t(`${k}saved`));
      onClose();
    } catch (error) {
      // 2026-12-19 (Q1): 400 POS_MERCHANT_ID_INVALID lists the outlets in restroIds - mark those outlets' inputs.
      // (review fix 1) The backend's CodedApiException handler puts details at the TOP level of the body, next to
      // code/message - there is no `details` key - so read data.restroIds.
      const ids = (error as { response?: { data?: { restroIds?: unknown } } })?.response?.data?.restroIds;
      if (isPosMerchantIdInvalidError(error) && Array.isArray(ids) && ids.length) {
        ids.forEach((id) => setError(`outlets.${String(id)}`, { message: POS_MERCHANT_ID_REQUIRED_KEY }));
        return;
      }
      toast.error(getErrorMessage(error, t(`${k}failed`)));
    }
  };

  return (
    <>
      <form id="brand-pos-form" onSubmit={handleSubmit(submit)} className="space-y-5" autoComplete="off">
        <div className="space-y-2">
          <Label className="text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">
            {t(`${k}usesPos`)}
            <RequiredMark />
          </Label>
          <Tabs
            value={usesPos ? "yes" : "no"}
            onValueChange={(v) => setValue("usesPos", v === "yes", { shouldValidate: false })}
          >
            <TabsList className="bg-slate-100/50 dark:bg-slate-800/50 p-1 h-auto inline-flex gap-1 rounded-full border border-slate-200 dark:border-slate-700">
              {(["yes", "no"] as const).map((id) => (
                <TabsTrigger
                  key={id}
                  value={id}
                  className="rounded-full px-6 py-2 font-bold text-sm transition-all data-[state=active]:bg-slate-900 data-[state=active]:text-white dark:data-[state=active]:bg-white dark:data-[state=active]:text-slate-900 data-[state=active]:shadow-md"
                >
                  {t(`${k}${id}`)}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </div>

        {usesPos && (
          <div className="space-y-1.5">
            <Label htmlFor="brand-pos-provider" className="text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">
              {t(`${k}provider`)}
              <RequiredMark />
            </Label>
            <Controller
              control={control}
              name="posProvider"
              render={({ field }) => (
                <PosProviderSelect inputId="brand-pos-provider" value={field.value} onChange={field.onChange} options={providerOptions} />
              )}
            />
            {errors.posProvider && <p className="text-xs font-medium text-red-500 dark:text-red-400">{errors.posProvider.message}</p>}
          </div>
        )}

        {needsMerchantIds && (
          <div className="space-y-4">
            {pos.outlets.map((o) => (
              <Controller
                key={o.restroId}
                control={control}
                name={`outlets.${o.restroId}`}
                render={({ field }) => (
                  <PosMerchantIdField
                    id={`brand-pos-merchant-${o.restroId}`}
                    label={`${merchantLabel} - ${o.restroName}`}
                    required
                    value={field.value ?? ""}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    errorKey={errors.outlets?.[o.restroId]?.message}
                    labelClassName="text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest"
                  />
                )}
              />
            ))}
            <p className="text-xs text-slate-500 dark:text-slate-400">{t(`${k}linkAfterApproval`)}</p>
          </div>
        )}
      </form>
      <DialogFooter className="flex-col sm:flex-row gap-3">
        <Button
          type="button"
          variant="outline"
          disabled={save.isPending}
          onClick={onClose}
          className="flex-1 h-12 rounded-xl text-sm font-bold text-[#1a2b4b] dark:text-white dark:bg-slate-900 dark:border-slate-700 dark:hover:bg-slate-800"
        >
          {t(`${k}cancel`)}
        </Button>
        <Button
          type="submit"
          form="brand-pos-form"
          variant="orange"
          disabled={save.isPending}
          className="flex-1 h-12 rounded-xl text-sm font-bold gap-2"
        >
          {save.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
          {t(`${k}save`)}
        </Button>
      </DialogFooter>
    </>
  );
};
