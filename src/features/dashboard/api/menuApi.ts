import type { Category, MenuItem } from '@/types/menuTypes';
import { useDeactivatedOffersStore, type DeactivatedOffer } from '../store/useDeactivatedOffersStore';
import { delay, MOCK_MENU_SCORE } from './data/mockData';
import { spiceLevelFromApi } from '../components/MenuEditor/spiceLevel';

/**
 * Data representing menu health metrics.
 */
export interface MenuScoreData {
    score: number;
    thresholdScore: number;
    status: string;
    lastUpdated: string;
}

import { api } from '@/api/axios';

/**
 * Backend DTO for a Menu Category.
 */
export interface CategoryResponseDTO {
    id: number;
    categoryName: string;
    description?: string;
    isActive: boolean;
    discount: number;
    isAbsolute: boolean;
    itemCount: number;
    parentCategoryId?: number | null;
}

/**
 * Backend DTO for a Menu Item.
 */
export interface MenuItemResponseDTO {
    id: number;
    name: string;
    description?: string;
    image?: string;
    imageTag?: string;
    categoryId: number;
    categoryName: string;
    brandId: string;
    restroId?: string;
    isActive: boolean;
    servingOptions: string;
    status: string;
    isCustomizable: boolean;
    variantCount: number;
    originalProductId?: number | null;
    // 2026-10-26: the list API nests a parent's variants here (same shape, one level deep).
    productVariants?: MenuItemResponseDTO[];
    foodType: string;
    servCount: number;
    spiceLevel: string;
    portionSize: string;
    weight: string;
    maxQuantityPerOrder: number;
    frostingType: string;
    isPromoted: boolean;
    itemTypes: string[];
    tags: string[];
    allergyWarnings: string[];
    
    // Price Fields (Restaurant Context Only)
    price?: number;
    discount?: number;
    isAbsoluteDiscount?: boolean; // 2026-11-11: true = ₹, false = %
    finalPrice?: number;
    packagingFees?: number;
    taxPercentage?: number;

    // Availability Fields (Restaurant Context Only)
    isAvailable?: boolean;
    isBlocked?: boolean;
    blockedReason?: string | null;

    // Brand Summary Fields
    unavailableRestaurantCount?: number;
    restaurantCount?: number; // 2026-11-11: all the brand's outlets
}

/**
 * Fetches the current menu categories.
 * Returns categories mapped to the internal `Category` type.
 * @returns {Promise<Category[]>}
 */
export const fetchCategories = async (restroId?: string): Promise<Category[]> => {
    // Note: Assuming a non-paginated or large page fetch for the initial category tree.
    // Replace with standard pagination logic if the backend requires strict pagination for categories.
    // 2026-12-12 (backend M56): the outlet picked in the header. A POS-managed brand has one menu per outlet and
    // lists its categories only with restroId; for every other brand the list is the same with or without it.
    const response = await api.get<{ content: CategoryResponseDTO[] }>('/api/v1/menu/categories/', {
        params: restroId ? { size: 100, restroId } : { size: 100 },
    });
    
    // Fallback to empty array if content is missing
    const content = response.data?.content || [];

    return content.map((dto: CategoryResponseDTO) => ({
        id: dto.id,
        name: dto.categoryName,
        description: dto.description,
        status: dto.isActive ? 'active' : 'inactive',
        itemCount: dto.itemCount,
        parentCategoryId: dto.parentCategoryId,
        items: undefined, // Items are fetched on demand
    }));
};

/**
 * Paginated response for menu items.
 */
export interface PaginatedItems {
    items: MenuItem[];
    totalPages: number;
    currentPage: number;
}

/**
 * Maps one list-API row to the store's MenuItem. 2026-10-26: extracted from fetchCategoryItems so
 * nested variants (productVariants) go through the same mapping - they used to be dropped.
 */
const mapListItem = (dto: MenuItemResponseDTO): MenuItem => ({
    id: dto.id,
    name: dto.name,
    description: dto.description || '',
    itemPrice: dto.price || 0, // Fallback if no restro context
    discountAmount: dto.discount || 0,
    price: dto.finalPrice || 0, // Deprecated field mapping for safety
    image: dto.image || '',
    foodType: (dto.foodType?.toUpperCase() || 'VEG') as any, // 'veg' -> 'VEG'
    isCustomisable: dto.isCustomizable,
    // 2026-11-11: availability is per outlet. An outlet-scoped list (restroId set) gives that
    // outlet's value; the "All Locations" list gives counts. It used to be stored under a fake
    // 'default' key that no screen looked up, so every dish showed "Out of stock".
    inStock: dto.restroId ? { [dto.restroId]: dto.isAvailable ?? true } : {},
    ...(dto.restroId ? {} : {
        restaurantCount: dto.restaurantCount ?? 0,
        availableRestaurantCount: Math.max(0, (dto.restaurantCount ?? 0) - (dto.unavailableRestaurantCount ?? 0)),
    }),
    taxAmount: dto.taxPercentage || 0,
    packagingCharges: dto.packagingFees || 0,
    // 2026-11-11: the list now returns the ₹/% flag (was hardcoded ₹). A row with no discount
    // starts on ₹ - the DB default for that column is % (false), which would surprise the user.
    discountIsAbsolute: dto.discount ? (dto.isAbsoluteDiscount ?? true) : true,
    status: dto.isActive ? 'active' : 'inactive',
    categoryId: dto.categoryId,
    tags: (dto.tags?.map(t => t.toUpperCase()) || []) as any,
    itemType: (dto.itemTypes?.map(t => t.toUpperCase()) || []) as any,
    serviceType: (dto.servingOptions?.toUpperCase() || 'BOTH') as any,
    // 2026-10-21: was never mapped, so editing an item reset it to the form default and
    // saving overwrote the stored level.
    spiceLevel: spiceLevelFromApi(dto.spiceLevel),
    originalProductId: dto.originalProductId ?? null,
    productVariants: dto.productVariants?.map(mapListItem) ?? [],
});

/**
 * Fetches items for a specific category with pagination.
 * @param {number} categoryId 
 * @param {number} page 
 * @param {number} limit 
 * @param {string} searchQuery
 * @param {any} filters
 * @returns {Promise<PaginatedItems>}
 */
export interface MenuFilters {
    stock?: ('in_stock' | 'out_of_stock')[];
    foodType?: ('VEG' | 'NON_VEG' | 'CONTAINS_EGG')[];
    discounted?: boolean | null;
}

export const fetchCategoryItems = async (
    categoryId: number,
    page = 1,
    limit = 5,
    searchQuery = '',
    filters: MenuFilters = {},
    // 2026-11-11: optional outlet. Without it a brand user gets the brand-wide price row, so the
    // Item Level Discount page (one outlet's prices) passes it; the menu editor doesn't.
    restaurantId?: string
): Promise<PaginatedItems> => {
    try {
        const queryParams = new URLSearchParams();
        queryParams.append('categoryId', categoryId.toString());
        if (restaurantId) queryParams.append('restaurantId', restaurantId);
        queryParams.append('page', (page - 1).toString()); // Backend is 0-indexed
        queryParams.append('size', limit.toString());
        
        if (searchQuery) queryParams.append('searchQuery', searchQuery);
        
        if (filters) {
            if (filters.foodType && filters.foodType.length > 0) {
                // Map frontend food types to backend enum format (e.g., 'veg' -> 'VEG')
                filters.foodType.forEach(ft => queryParams.append('foodType', ft.toUpperCase()));
            }
            if (filters.stock && filters.stock.length > 0) {
                // We map 'in_stock' to isAvailable=true, 'out_of_stock' to isAvailable=false.
                // Assuming the backend handles these mutually exclusive, or we simplify for the first active filter.
                if (filters.stock.includes('in_stock')) queryParams.append('isAvailable', 'true');
                else if (filters.stock.includes('out_of_stock')) queryParams.append('isAvailable', 'false');
            }
            if (filters.discounted !== null && filters.discounted !== undefined) {
                // Approximate 'hasDiscount' to 'isPromoted' based on DTO mapping
                queryParams.append('isPromoted', filters.discounted.toString());
            }
        }

        // 2026-12-21 (infinite scroll fix): the backend serializes pages VIA_DTO (WebConfig) - paging sits under
        // `page` ({ size, number, totalElements, totalPages }), not at the top level. Reading the old top-level
        // totalPages / pageable.pageNumber always gave "1 of 1", so only a category's first page ever loaded.
        // The legacy fields stay as a fallback.
        const response = await api.get<{
            content: MenuItemResponseDTO[];
            page?: { number: number; totalPages: number };
            totalPages?: number;
            pageable?: { pageNumber: number };
        }>(`/api/v1/menu/items?${queryParams.toString()}`);
        
        const mappedItems: MenuItem[] = (response.data.content || []).map(mapListItem);
        const pageNumber = response.data.page?.number ?? response.data.pageable?.pageNumber ?? 0;
        const totalPages = response.data.page?.totalPages ?? response.data.totalPages ?? 1;

        return {
            items: mappedItems,
            totalPages: totalPages || 1,
            // Convert back to 1-indexed for frontend
            currentPage: pageNumber + 1
        };
    } catch (error) {
        console.error(`API Call: Error fetching items for category ${categoryId}:`, error);
        throw error;
    }
};

/**
 * Fetches the current menu score from the server.
 * @returns {Promise<MenuScoreData>}
 */
export const fetchMenuScore = async (): Promise<MenuScoreData> => {
    await delay(800); // Simulate network delay
    return { ...MOCK_MENU_SCORE };
};

/**
 * Submits menu changes to the server concurrently (Batch to Concurrent PATCH).
 * @param {Record<string, unknown>[]} updates - The array of item updates.
 * @returns {Promise<{ success: boolean }>}
 */
export const updateMenu = async (updates: Record<string, unknown>[]): Promise<{ success: boolean }> => {
    try {
        console.log('API Call: Concurrently updating menu items with data:', updates);
        
        // Map batch updates to individual PATCH requests
        const patchPromises = updates.map(update => {
            const { itemId, restroId, ...changes } = update;
            
            // itemPrice/packagingCharges/taxAmount/foodType already match the backend's
            // MenuItemRequestDTO field names byte-for-byte (verified against
            // ustart-backend), so the spread above already carries them through
            // correctly - no renaming needed, just the actual status -> isActive mapping.
            const payload: any = { ...changes };
            if (payload.status !== undefined) payload.isActive = payload.status === 'active';
            
            // Remove frontend specific fields that shouldn't go to backend
            delete payload.status;
            delete payload.inStock;
            // 2026-11-11: the backend's names for the dish discount (the old names were ignored,
            // so discounts never saved). The store always sends the amount and flag together.
            if (payload.discountAmount !== undefined) {
                payload.itemDiscount = payload.discountAmount;
                payload.isAbsoluteDiscount = payload.discountIsAbsolute;
            }
            delete payload.discountAmount;
            delete payload.discountIsAbsolute;
            delete payload.price; // Read-only on backend
            delete payload.isCustomisable; // Read-only on backend
            delete payload.productVariants; // 2026-10-26: display-only nesting, not an item field

            const queryParams = new URLSearchParams();
            queryParams.append('itemId', String(itemId));
            if (restroId) queryParams.append('restaurantId', String(restroId));

            return api.patch(`/api/v1/menu/items?${queryParams.toString()}`, payload);
        });

        await Promise.all(patchPromises);
        return { success: true };
    } catch (error) {
        console.error('API Call: Error updating menu items incrementally:', error);
        throw error;
    }
};

/**
 * 2026-11-11: price / discount / availability saved straight away (not through the review list -
 * user decision). restaurantId = that outlet only; undefined = every outlet of the brand.
 * Only the fields given are sent; the backend needs isAbsoluteDiscount whenever itemDiscount is set.
 */
export interface ItemOutletFields {
    itemPrice?: number;
    itemDiscount?: number;
    isAbsoluteDiscount?: boolean;
    isAvailable?: boolean;
}

export const patchItemOutletFields = async (
    itemId: number,
    restaurantId: string | undefined,
    fields: ItemOutletFields,
): Promise<void> => {
    await api.patch('/api/v1/menu/items', fields, {
        params: restaurantId ? { itemId, restaurantId } : { itemId },
    });
};

/** 2026-11-11: one dish's discount at one outlet (Item Level Discount page). discount 0 removes it. */
export const updateItemDiscount = (itemId: number, restaurantId: string, discount: number, isAbsolute: boolean) =>
    patchItemOutletFields(itemId, restaurantId, { itemDiscount: discount, isAbsoluteDiscount: isAbsolute });

/**
 * Creates a new category on the server.
 * @returns {Promise<{ success: boolean, category: Category }>}
 */
export const createCategory = async (data: { name: string; description?: string; parentCategoryId?: number | null }): Promise<{ success: boolean; category: Category }> => {
    try {
        const payload = {
            categoryName: data.name,
            categoryDescription: data.description,
            parentCategoryId: data.parentCategoryId,
            isActive: true,
            discount: 0,
            isAbsoluteDiscount: true,
        };
        const response = await api.post<CategoryResponseDTO>('/api/v1/menu/categories', payload);
        const dto = response.data;
        const newCategory: Category = {
            id: dto.id,
            name: dto.categoryName,
            description: dto.description,
            parentCategoryId: dto.parentCategoryId,
            subCategories: [],
            itemCount: dto.itemCount || 0,
            currentPage: 1,
            totalPages: 1,
            items: [],
            status: dto.isActive ? 'active' : 'inactive',
        };
        return { success: true, category: newCategory };
    } catch (error) {
        console.error('API Call: Error creating category:', error);
        throw error;
    }
};

/**
 * Backend detail DTO (GET /api/v1/menu/items/{id}) - only the fields the variant form reads.
 */
interface MenuItemDetailDTO extends Omit<MenuItemResponseDTO, 'portionSize' | 'productVariants'> {
    portionSize?: string | null;
    calories?: string | null;
    protein?: string | null;
    carbs?: string | null;
    fats?: string | null;
    startTime?: string | null;
    endTime?: string | null;
    allDay?: boolean | null;
}

/**
 * 2026-10-26: one item's full details, for the variant form. The list API leaves out allergens,
 * frosting, serves, portion, weight, max quantity, nutrition and timings, so prefilling a variant
 * from a saved parent (or editing a saved variant) needs this. Without restaurantId the backend
 * returns the brand-wide price row.
 */
export const fetchMenuItemDetail = async (itemId: number): Promise<MenuItem> => {
    const { data: dto } = await api.get<MenuItemDetailDTO>(`/api/v1/menu/items/${itemId}`);
    const portion = dto.portionSize ? Number(dto.portionSize) : NaN;
    return {
        ...mapListItem({ ...dto, portionSize: dto.portionSize ?? '', productVariants: [] }),
        isFrosting: (dto.frostingType?.toUpperCase() || 'NO') as MenuItem['isFrosting'],
        serves: dto.servCount ?? undefined,
        portionSize: Number.isFinite(portion) ? portion : undefined,
        weight: dto.weight || '',
        maxQuantity: dto.maxQuantityPerOrder ?? undefined,
        allergens: (dto.allergyWarnings?.map(a => a.toUpperCase()) || []) as MenuItem['allergens'],
        isAiGeneratedImage: dto.imageTag === 'AI',
        availability: {
            startTime: dto.startTime?.slice(0, 5) || '09:00',
            endTime: dto.endTime?.slice(0, 5) || '23:00',
            allDay: dto.allDay ?? true,
        },
        nutritionalInfo: {
            calories: dto.calories || '',
            protein: dto.protein || '',
            carbs: dto.carbs || '',
            fats: dto.fats || '',
        },
    };
};

/**
 * Creates a new menu item on the server.
 * @returns {Promise<{ success: boolean; item: MenuItem }>}
 */
export const createMenuItem = async (categoryId: number, itemData: Partial<MenuItem>): Promise<{ success: boolean; item: MenuItem }> => {
    try {
        const payload = {
            categoryId: categoryId,
            name: itemData.name || 'New Item',
            itemPrice: itemData.itemPrice || 0,
            packagingCharges: itemData.packagingCharges || 0,
            // ?? not ||: 0 is "Exempt" (TaxRateSelect) - || turned it into 5% (2026-10-21).
            taxAmount: itemData.taxAmount ?? 5,
            foodType: itemData.foodType || 'VEG',
            serviceType: itemData.serviceType || 'BOTH',
            itemType: itemData.itemType || ['SOLID'],
            isFrosting: itemData.isFrosting || 'NO',
            // ?? not ||: 0 is "Sweet", a valid level (2026-10-21).
            spiceLevel: itemData.spiceLevel ?? 1,
            description: itemData.description || '',
            serves: itemData.serves || 1,
            portionSize: itemData.portionSize || 1,
            weight: itemData.weight || '',
            maxQuantity: itemData.maxQuantity || 10,
            tags: itemData.tags || [],
            allergens: itemData.allergens || [],
            availability: itemData.availability || { startTime: "00:00", endTime: "23:59", allDay: true },
            isAvailable: true,
            image: itemData.image || '',
            isAiGeneratedImage: itemData.isAiGeneratedImage || false,
            // 2026-10-26: set for a variant - the backend links it to this parent. submitChanges
            // only sends real (saved) parent ids here.
            originalProductId: itemData.originalProductId ?? undefined,
        };

        const response = await api.post<{ menuItemId: number, name: string }>('/api/v1/menu/items', payload);
        
        // Reconstruct local representation for the store since the POST doesn't return the full DTO
        const newItem: MenuItem = {
            id: response.data.menuItemId,
            name: response.data.name,
            description: payload.description,
            itemPrice: payload.itemPrice,
            discountAmount: 0,
            image: payload.image,
            foodType: payload.foodType as any,
            isCustomisable: false,
            inStock: { 'default': true },
            taxAmount: payload.taxAmount,
            packagingCharges: payload.packagingCharges,
            discountIsAbsolute: true,
            categoryId: categoryId,
            serviceType: payload.serviceType as any,
            itemType: payload.itemType as any,
        };

        return { success: true, item: newItem };
    } catch (error) {
        console.error(`API Call: Error creating item in category ${categoryId}:`, error);
        throw error;
    }
};

/**
 * Updates an exisiting category on the server.
 * @returns {Promise<{ success: boolean, category: Category }>}
 */
export const patchCategory = async (categoryId: number, data: { name?: string; description?: string; parentCategoryId?: number | null }): Promise<{ success: boolean; category: Category }> => {
    try {
        const payload: any = {};
        if (data.name !== undefined) payload.categoryName = data.name;
        if (data.description !== undefined) payload.categoryDescription = data.description;
        if (data.parentCategoryId !== undefined) payload.parentCategoryId = data.parentCategoryId;

        const response = await api.patch<CategoryResponseDTO>(`/api/v1/menu/categories/?id=${categoryId}`, payload);
        const dto = response.data;
        
        const updatedCategory: Category = {
            id: dto.id,
            name: dto.categoryName,
            description: dto.description,
            parentCategoryId: dto.parentCategoryId,
            subCategories: [], // Usually subcategories aren't part of a single row update but let's keep it consistent
            itemCount: dto.itemCount || 0,
            currentPage: 1,
            totalPages: 1,
            items: [],
            status: dto.isActive ? 'active' : 'inactive',
        };
        return { success: true, category: updatedCategory };
    } catch (error) {
        console.error(`API Call: Error patching category ${categoryId}:`, error);
        throw error;
    }
};
/**
 * Deletes a category from the server.
 * @returns {Promise<{ success: boolean }>}
 */
export const deleteCategory = async (categoryId: number): Promise<{ success: boolean }> => {
    try {
        // 2026-12-04: the response lists offers switched off because they used this category or its dishes.
        const { data } = await api.delete<{ deactivatedOffers?: DeactivatedOffer[] }>(`/api/v1/menu/categories/?id=${categoryId}`);
        useDeactivatedOffersStore.getState().show(data?.deactivatedOffers);
        return { success: true };
    } catch (error) {
        console.error(`API Call: Error deleting category ${categoryId}:`, error);
        throw error;
    }
};

/**
 * Deletes a menu item from the server.
 * @returns {Promise<{ success: boolean }>}
 */
export const deleteMenuItem = async (itemId: number): Promise<{ success: boolean }> => {
    try {
        // 2026-12-04: the response lists offers switched off because they used this dish (or its variants).
        const { data } = await api.delete<{ deactivatedOffers?: DeactivatedOffer[] }>(`/api/v1/menu/items?itemId=${itemId}`);
        useDeactivatedOffersStore.getState().show(data?.deactivatedOffers);
        return { success: true };
    } catch (error) {
        console.error(`API Call: Error deleting menu item ${itemId}:`, error);
        throw error;
    }
};

/**
 * Toggles the status of a category (active/inactive).
 * @returns {Promise<{ success: boolean }>}
 */
export const toggleCategoryStatus = async (categoryId: number, status: 'active' | 'inactive'): Promise<{ success: boolean }> => {
    try {
        await api.patch(`/api/v1/menu/categories/?id=${categoryId}`, {
            isActive: status === 'active'
        });
        return { success: true };
    } catch (error) {
        console.error(`API Call: Error toggling category ${categoryId} status:`, error);
        throw error;
    }
};
