import type { PosProvider } from "@/types/onboardingTypes";

/**
 * 2026-12-12: whether an outlet gives an id at its brand's POS comes from the provider's own data
 * (requiresOutletRef from GET /api/v1/pos-providers) - never from the provider's name - so a new provider only
 * needs its row flagged on the backend. Shared by onboarding, add-outlet and edit-outlet forms.
 * 2026-12-18 (user decisions 1-2, review RW-1/RW-2; was posStoreRef.ts): the partner enters the outlet's
 * **merchant ID** (posMerchantId, e.g. "Petpooja Outlet ID", label = provider's merchantIdLabel). The POS's
 * restaurant ID (posStoreRef / restID) is issued by the POS and entered by UStart only: the partner never sends,
 * sees or is asked for it (the backend answers 400 POS_STORE_REF_NOT_ALLOWED).
 * 2026-12-19 (user decision U1): the merchant ID is entered once, at create, and is read-only everywhere after
 * that - so the 409 POS_MERCHANT_ID_LOCKED handling and the "locked" helpers were removed.
 */

/** Same limit as the backend (trimmed, max 64); enforced by the input's maxLength. */
export const POS_MERCHANT_ID_MAX_LENGTH = 64;

/** Zod/setError messages are i18n keys; PosMerchantIdField renders them with the provider's label. */
export const POS_MERCHANT_ID_REQUIRED_KEY = "onboarding.restaurant.form.posMerchantIdRequired";

/**
 * The listed provider by id (outlet forms: the brand's posProviderId) or by name (onboarding: the
 * CreatableSelect value, matched case-insensitively like the backend). Custom names match nothing.
 */
export const findPosProvider = (
  providers: PosProvider[] | undefined,
  by: { id?: number | null; name?: string | null },
): PosProvider | undefined => {
  if (!providers) return undefined;
  if (by.id != null) return providers.find((p) => p.posProviderId === by.id);
  const name = by.name?.trim().toLowerCase();
  return name ? providers.find((p) => p.posProviderName.trim().toLowerCase() === name) : undefined;
};

/** Field label: the provider's own merchantIdLabel, else a generic one (both shown as data, not hints). */
export const posMerchantIdLabel = (provider: PosProvider | undefined, t: (key: string) => string): string =>
  provider?.merchantIdLabel?.trim() || t("dashboard.outletInfo.fields.posMerchantId");

/**
 * Zod rule shared by both schemas: `posMerchantIdRequired` is a UI-only flag the form sets (it
 * depends on fetched provider data, which a static schema can't see).
 */
export const isPosMerchantIdMissing = (data: { posMerchantId?: string; posMerchantIdRequired?: boolean }) =>
  !!data.posMerchantIdRequired && !data.posMerchantId?.trim();

/** The backend's coded error body ({ status, code, message }). */
const errorCode = (error: unknown): { status?: number; code?: string } => {
  const response = (error as { response?: { status?: number; data?: { code?: unknown } } } | null)?.response;
  return { status: response?.status, code: typeof response?.data?.code === "string" ? response.data.code : undefined };
};

/** 400 POS_MERCHANT_ID_INVALID: blank / over 64 characters - shown on the field as "{label} is required". */
export const isPosMerchantIdInvalidError = (error: unknown): boolean => {
  const { status, code } = errorCode(error);
  return status === 400 && code === "POS_MERCHANT_ID_INVALID";
};
