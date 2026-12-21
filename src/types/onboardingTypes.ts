import type { RestroDay } from './restaurantTypes';

export interface Cuisine {
    cuisineId: number;
    cuisineName: string;
    cuisineDescription: string;
}

export interface PosProvider {
    posProviderId: number;
    posProviderName: string;
    // 2026-12-12: provider data that decides whether outlets give an id at the POS
    // (see features/onboarding/utils/posMerchantId.ts). outletRefLabel is null when not required.
    code?: string;
    requiresOutletRef?: boolean;
    outletRefLabel?: string | null;
    // 2026-12-18 (RW-1): label of the merchant ID the partner enters (e.g. "Petpooja Outlet ID").
    // outletRefLabel names the POS's restaurant ID, which only UStart enters - not shown to partners.
    merchantIdLabel?: string | null;
}

/**
 * 2026-12-18 (user decision 3): a POS-mapped outlet's / brand's coarse go-live state. WAITING_FOR_ACTIVATION =
 * approved, UStart is setting it up; ACTIVE = live. null / absent = not POS-mapped, or still in review. The
 * partner sees only these two states, never UStart's internal steps.
 */
export type PosOnboarding = 'WAITING_FOR_ACTIVATION' | 'ACTIVE';

export interface PersonalInfo {
    fullName: string;
    designation: string;
    email: string;
    mobile: string;
    whatsapp: string;
    isSameAsMobile: boolean;
    isAuthorizedSignatory: boolean;
    // Only meaningful when isAuthorizedSignatory is false - the real signatory's details for
    // the partner agreement's "Owner/Authorized Signatory" field. Not verified, no account.
    authorizedSignatoryName?: string;
    authorizedSignatoryEmail?: string;
    authorizedSignatoryMobile?: string;
}

export interface RestaurantInfo {
    companyName?: string;
    hasMultipleBranches: boolean;
    panNumber: string;
    gstNumber: string | null;
    registeredAddress: string;
    restaurantName: string;
    restaurantAddress?: string;
    location?: string;
    usesPos: boolean;
    posProvider?: string;
    // 2026-12-18 (RW-1, was posStoreRef): the single outlet's merchant ID, only when the provider has
    // requiresOutletRef. The POS's restaurant ID is never sent (400 POS_STORE_REF_NOT_ALLOWED).
    posMerchantId?: string;
}

export interface AboutRestaurant {
    foodTypes: {
        isVegAvailable: boolean;
        isNonVegAvailable: boolean;
        isEggAvailable: boolean;
    };
    cuisines: number[];
    menuImages: string[];
    // 2026-10-20: two separate images, exactly one sent by branch type (backend validates):
    // dishImage = 16:9 outlet image (single-branch), brandLogo = square logo (multi-branch).
    dishImage?: string;
    brandLogo?: string;
    // Backend routes these to Brand (multi-branch default) or Restaurant (single-outlet).
    servingOptions: ('DELIVERY' | 'DINE_IN' | 'BOTH')[];
    operatingHours: RestroDay[];
    diningHours?: RestroDay[]; // only required/sent when servingOptions includes DINE_IN
    diningMenuImages: string[];
}

export interface OnboardingDocuments {
    fssaiDocument: string;
    fssaiNumber: string;
    fssaiExpiryDate: string; // ISO date string (yyyy-MM-dd)
    accountNumber: string;
    ifscCode: string;
    accountHolderName: string;
    bankName: string;
    branchName: string;
    // Partner agreement e-sign - the generated/uploaded PDF, the typed signature name, and the
    // marketing-consent checkbox state.
    agreementDocument: string;
    signeeName: string;
    agreedToPromotionalEmails: boolean;
}

export interface OnboardingData {
    personalInfo?: PersonalInfo;
    restaurantInfo?: RestaurantInfo;
    aboutRestaurant?: AboutRestaurant;
    documents?: OnboardingDocuments;
}

export interface OnboardingStatusResponse {
    status: 'APPROVAL_PENDING' | 'ACTION_REQUIRED' | 'APPROVED' | 'REJECTED' | 'ACTIVE' | 'BLOCKED' | 'ON_HOLD' | 'APPROVED_BUT_MENU_PENDING' | 'UPDATE_APPROVAL_PENDING'; // 2026-11-12: brand edit awaiting approval
    isEditLocked: boolean;
    message: string;
    reason?: string;
    supportInfo: {
        email: string;
        phone: string;
        supportId: string;
    };
    submittedAt?: string;
    updatedAt?: string;
    isMultipleRestro?: boolean | null;
    restaurant?: {
        restroId?: string;
        restroName?: string;
        status?: string;
    } | null;
}
