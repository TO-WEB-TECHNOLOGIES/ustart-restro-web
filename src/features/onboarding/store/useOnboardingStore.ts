import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { PersonalInfoValues, BankDetailsValues } from '../schemas';
import type { OnboardingData } from '@/types/onboardingTypes';
import { type AssociatedUser, type RestroDay } from '@/types/restaurantTypes';
import { createDefaultScheduleDays } from '../utils/scheduleValidation';

export interface RestaurantInfoState {
    companyName?: string;
    hasMultipleBranches?: boolean;
    panNumber?: string;
    gstNumber?: string | null;
    registeredAddress?: string;
    restaurantName?: string;
    restaurantAddress?: string;
    location?: string;
    usesPos?: boolean;
    posProvider?: string;
    // 2026-12-18 (RW-1, was posStoreRef): the single outlet's merchant ID (only when the provider requires one).
    posMerchantId?: string;
}

export interface AboutRestaurantState {
    foodTypes: {
        isVegAvailable: boolean;
        isNonVegAvailable: boolean;
        isEggAvailable: boolean;
    };
    cuisines: number[];
    menuImages?: (File | string)[];
    dishImage?: File | string;
    // 2026-10-20: square brand logo, multi-branch only (dishImage = single-branch outlet image).
    brandLogo?: File | string;
    // Backend routes these to Brand (multi-branch default) or Restaurant (single-outlet) -
    // the frontend just collects them here alongside the rest of the "about" slice.
    servingOptions?: ('DELIVERY' | 'DINE_IN' | 'BOTH')[];
    operatingHours?: RestroDay[];
    diningHours?: RestroDay[];
    diningMenuImages?: (File | string)[];
}

export interface ManagerInfo {
    userId?: string;
    isUserManaging: boolean;
    name?: string;
    email?: string;
    whatsapp?: string;
    mobile?: string;
}

export interface RestaurantSettings {
    servingOptions: ('DELIVERY' | 'DINE_IN' | 'BOTH')[];
    hasDeliveryPartners: boolean;
    isDeliveryViaUSTART: boolean;
    management: ManagerInfo;
}

export interface OnboardingState {
    currentStep: number;
    personalInfo: PersonalInfoValues;
    restaurantInfo: RestaurantInfoState;
    aboutRestaurant: AboutRestaurantState;
    documents: Partial<BankDetailsValues>;
    restaurantSettings: Record<string, RestaurantSettings>;
    isEditing: boolean;
    initialData: OnboardingData | null;
    associatedUsers: AssociatedUser[];

    // Actions
    setPersonalInfo: (data: PersonalInfoValues) => void;
    setRestaurantInfo: (data: Partial<RestaurantInfoState>) => void;
    setAboutRestaurant: (data: Partial<AboutRestaurantState>) => void;
    setDocuments: (data: Partial<BankDetailsValues>) => void;
    setRestaurantSettings: (restroId: string, settings: Partial<RestaurantSettings>) => void;
    setIsEditing: (status: boolean) => void;
    setInitialData: (data: OnboardingData | null) => void;
    setCurrentStep: (step: number) => void;
    setAssociatedUsers: (users: AssociatedUser[]) => void;
    clearAssociatedUsers: () => void;
    reset: () => void;
}

const initialState = {
    currentStep: 1,
    isEditing: false,
    initialData: null,
    associatedUsers: [],
    personalInfo: {
        fullName: '',
        designation: '',
        email: '',
        mobile: '',
        whatsapp: '',
        isSameAsMobile: false,
        isAuthorizedSignatory: true,
        authorizedSignatoryName: '',
        authorizedSignatoryEmail: '',
        authorizedSignatoryMobile: '',
    },
    restaurantInfo: {
        // Initialize other fields as undefined or empty strings to avoid uncontrolled/controlled warnings if used directly
        companyName: '',
        hasMultipleBranches: false,
        panNumber: '',
        gstNumber: '',
        registeredAddress: '',
        restaurantName: '',
        restaurantAddress: '',
        location: '',
        usesPos: false,
        posProvider: '',
        posMerchantId: '',
    },
    aboutRestaurant: {
        foodTypes: {
            isVegAvailable: false,
            isNonVegAvailable: false,
            isEggAvailable: false,
        },
        cuisines: [],
        menuImages: [],
        dishImage: undefined,
        brandLogo: undefined,
        servingOptions: ['DELIVERY'] as ('DELIVERY' | 'DINE_IN')[],
        operatingHours: createDefaultScheduleDays(),
        diningHours: createDefaultScheduleDays(),
        diningMenuImages: [],
    },
    documents: {
        fssaiDocument: undefined,
        fssaiNumber: '',
        fssaiExpiryDate: '',
        accountNumber: '',
        ifscCode: '',
        accountHolderName: '',
        bankName: '',
        branchName: '',
    },
    restaurantSettings: {},
};

export const useOnboardingStore = create<OnboardingState>()(
    persist(
        (set) => ({
            ...initialState,
            setPersonalInfo: (data) => set((state) => ({
                personalInfo: { ...state.personalInfo, ...data }
            })),
            setRestaurantInfo: (data) => set((state) => ({
                restaurantInfo: { ...state.restaurantInfo, ...data }
            })),
            setAboutRestaurant: (data) => set((state) => ({
                aboutRestaurant: { ...state.aboutRestaurant, ...data }
            })),
            setDocuments: (data) => set((state) => ({
                documents: { ...state.documents, ...data }
            })),
            setRestaurantSettings: (restroId, settings) => set((state) => ({
                restaurantSettings: {
                    ...state.restaurantSettings,
                    [restroId]: {
                        ...(state.restaurantSettings[restroId] || {
                            servingOptions: ['DELIVERY'],
                            hasDeliveryPartners: false,
                            isDeliveryViaUSTART: false,
                            management: {
                                isUserManaging: true
                            }
                        }),
                        ...settings
                    }
                }
            })),
            setIsEditing: (status) => set({ isEditing: status }),
            setInitialData: (data) => set({ initialData: data }),
            setCurrentStep: (step) => set({ currentStep: step }),
            setAssociatedUsers: (users) => set({ associatedUsers: users }),
            clearAssociatedUsers: () => set({ associatedUsers: [] }),
            reset: () => set(initialState),
        }),
        {
            name: 'onboarding-storage',
            partialize: (state) => ({
                currentStep: state.currentStep,
                isEditing: state.isEditing,
                personalInfo: state.personalInfo,
                restaurantInfo: state.restaurantInfo,
                aboutRestaurant: {
                    ...state.aboutRestaurant,
                    // Persist only URLs (strings), drop File objects
                    menuImages: (state.aboutRestaurant.menuImages || []).filter(img => typeof img === 'string'),
                    dishImage: typeof state.aboutRestaurant.dishImage === 'string' ? state.aboutRestaurant.dishImage : undefined,
                    brandLogo: typeof state.aboutRestaurant.brandLogo === 'string' ? state.aboutRestaurant.brandLogo : undefined,
                    diningMenuImages: (state.aboutRestaurant.diningMenuImages || []).filter(img => typeof img === 'string'),
                },
                documents: {
                    ...state.documents,
                    // Persist only URLs (strings), drop File objects
                    fssaiDocument: typeof state.documents.fssaiDocument === 'string' ? state.documents.fssaiDocument : undefined,
                },
                restaurantSettings: state.restaurantSettings,
            }),
        }
    )
);
