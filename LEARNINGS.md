# LEARNINGS.md — ustart-restro

> Sacred project brain. Never delete. Read at session start to hydrate context.

---

## Project Overview

**ustart-restro** is a React/TypeScript restaurant-owner dashboard (web branch). It lets restaurant owners manage their menu, track orders, and run growth offers. The app is multi-tenant: a single owner can manage multiple restaurant locations (addressIds). It uses:

- **React + TypeScript** with Vite
- **Zustand** for global state (with sessionStorage persistence for menu edits)
- **React Router v6** (nested routes, lazy-loaded outlets)
- **Tailwind CSS** + CSS custom properties (`--color-primary-blue`, `--color-terracotta-green`, `--color-secondary-orange`)
- **Framer Motion** for animations
- **i18next** for i18n (EN + HI/Hindi)
- **Zod** for form validation
- **axios** wrapper at `@/api/axios`

---

## Key Architecture Decisions

### Menu Feature Architecture

The menu feature is split into two "outlet" pages mounted under `/dashboard/menu`:

| Route | Outlet | Purpose |
|-------|--------|---------|
| `/dashboard/menu` (index) | `MenuScore` | Menu health score, opportunities, CTA cards |
| `/dashboard/menu/edit` | `MenuEditor` | Full menu editor (categories + items) |
| `/dashboard/menu/stock` | `MenuEditor` | Same editor, stock-mode |
| `/dashboard/menu/taxes` | `MenuEditor` | Tab switches via `location.pathname` |
| `/dashboard/menu/charges` | `MenuEditor` | Same |
| `/dashboard/menu/new` | `MenuEditor` | New item add flow |
| `/dashboard/menu/review` | `MenuEditor` | Review unsaved changes before submit |

**Single `MenuEditor` component** handles all sub-routes via `location.pathname` pattern matching:
- `endsWith('/review')` → renders `<ReviewChanges />`
- `endsWith('/new')` → renders `<AddItemPage />`
- Otherwise → renders `<MenuItemList />`

### State: `useMenuStore` (Zustand + SessionStorage)

The central store at `src/features/dashboard/store/useMenuStore.ts` manages:

1. **Category tree**: Flat API data is transformed into a tree via `buildCategoryTree()`.
2. **On-demand item loading**: Items are NOT fetched with categories. They load when a category is selected (`setSelectedCategoryId` triggers `fetchCategoryItems`).
3. **Optimistic draft edits**: All local changes (price, stock, name, etc.) live in `updatedItems: Record<number, {original, current, isNewItem?}>`. The `categories` baseline is never mutated; edits are overlaid via the `useMenu` hook.
4. **Stale-while-revalidate**: Categories are cached for 30s (`REVALIDATE_TIME`). `isDirty` guard prevents re-fetch while unsaved changes exist.
5. **Infinite scroll pagination**: Items load page-by-page (5/page). `fetchNextPage` appends to the existing items array. `currentPage`/`totalPages` track progress per category.
6. **SessionStorage persistence**: Only `updatedItems`, `isDirty`, and `lastCategoriesFetch` survive page refresh (not the full categories tree).

### Submit Flow (Two-Phase)

1. User edits items → tracked in `updatedItems` (local only)
2. `MenuTabs` shows "See Changes" badge when `isDirty`
3. User goes to `/review` → sees `ReviewChanges` component
4. User clicks "Submit" → `submitChanges()`:
   - Splits `itemsToCreate` (negative temp IDs, `isNewItem:true`) vs `itemsToUpdate`
   - Fires all creates (`POST /api/v1/menu/items`) and updates (`PATCH /api/v1/menu/items`) concurrently via `Promise.all`
   - On success: clears `updatedItems`, forces category re-fetch to sync real IDs

### New Item Flow (Local-First)

`AddItemPage` → validates with Zod → calls `addNewItemLocally()`:
- Assigns a **negative temp ID** (`-Date.now()`) to avoid collision with real IDs
- Adds item to both `updatedItems` (with `isNewItem:true`) and `categories` tree (for immediate display)
- Supports "Add to stock immediately" toggle OR scheduled date/time (minimum 24h from now)
- The actual `POST` to backend happens only on final `submitChanges()`

### API Layer (`src/features/dashboard/api/menuApi.ts`)

- All functions use `api` (axios instance from `@/api/axios`)
- DTO ↔ internal type mapping happens here (e.g. `categoryName` → `name`, `isActive` → `status: 'active'|'inactive'`)
- **`fetchMenuScore` is still mocked** (uses `delay()` + `MOCK_MENU_SCORE` from `./data/mockData`)
- Backend pagination is 0-indexed; frontend is 1-indexed — conversion in `fetchCategoryItems`
- `inStock` on the backend is a single `isAvailable` boolean; frontend stores it as `Record<addressId, boolean>` — mapping is approximate (`'default'` key)

### Key Type Notes (`src/types/menuTypes.ts`)

- `MenuTag` has a typo: `'HIGH_PROTIEN'` (intentional in the type, renamed to `HIGH_PROTEIN` in the form value but the type hasn't been fully updated — see commit `bcbd589`)
- `isFrosting` values: `'FROSTED' | 'PRE' | 'NO'`
- `inStock` is `Record<string, boolean>` keyed by `addressId`

---

## Known Tech Debt

- **`fetchMenuScore` is mocked** — never hits a real API endpoint. Needs to be wired to a real backend.
- **`HIGH_PROTIEN` typo** — still in `MenuTag` type definition; `AddItemPage` sends `'HIGH_PROTEIN'` as the value but the type says `'HIGH_PROTIEN'`. Needs type sync.
- **`inStock` mapping is lossy** — API returns a single `isAvailable` bool per item; the frontend maps it to `{ 'default': bool }`. Multi-location stock management is not truly supported yet.
- **`discountIsAbsolute` defaults to `true`** in `fetchCategoryItems` — this is explicitly noted as an assumption since the API doesn't expose it.
- **`alert()` in `submitChanges`** — error handling uses `window.alert()`. Should be replaced with a toast/notification system.
- **`MenuTabs` tabs for `taxes` and `charges`** have no actual content rendered — `MenuEditor` falls through to `<MenuItemList>` for these paths (no dedicated component yet).
- **"Go to Add-Ons" button** in `CategorySidebar` footer has no `onClick` — it's a placeholder.
- **`Actions` button** in `MenuItemList` header has no functionality — placeholder.
- **`AddEditItemModal.tsx`** exists as a separate file — appears to be an older/alternative modal approach vs the new `AddItemPage` full-page flow. Relationship unclear.

---

## Component Map: Menu Feature

```
MenuScore (outlet)
  ├── MenuScoreGauge          (gauge SVG/canvas)
  ├── OpportunityCard         (x4, all behind "Coming Soon" overlay)
  └── ActionCard              (Photoshoot request — opens ComingSoonModal)

MenuEditor (outlet — handles edit/stock/taxes/charges/new/review paths)
  ├── MenuTabs                (top nav + Submit/Revert actions)
  ├── CategorySidebar         (w72 collapsible, hidden on review page)
  │   ├── AddCategoryModal    (create + edit category)
  │   ├── DeleteCategoryModal
  │   └── DisableCategoryModal
  ├── MenuItemList            (default view: items grid + infinite scroll)
  │   └── MenuItemCard        (single item row — edit/stock/block/delete)
  ├── AddItemPage             (full-page form, Zod-validated)
  └── ReviewChanges           (diff view of updatedItems)
```

---

## Changelog

### 2026-05-27 — Initial LEARNINGS.md Created
- First-time analysis of the codebase; no prior LEARNINGS.md existed.
- Documented menu architecture, store patterns, API layer, and tech debt.
- Key finding: Menu score API is still mocked; multi-location stock support is incomplete.

### 2026-05-27 — Fix: NaN price on newly added items
- **Bug**: After adding a new item via `AddItemPage`, the price showed as `NaN` in `MenuItemCard`.
- **Root cause**: `AddItemPage` form has no discount fields; `menuItemSchema` (Zod) doesn't define them either, so `.parse()` strips them. `addNewItemLocally` spread the stripped object into `MenuItem`, leaving `discountAmount` and `discountIsAbsolute` as `undefined`. `MenuItemCard` computes `finalPrice = itemPrice - (itemPrice * discountAmount / 100)` — when `discountIsAbsolute` is `undefined` (falsy), it takes the percentage branch, giving `NaN`.
- **Fix**: Added `discountAmount: 0` and `discountIsAbsolute: true` as defaults *before* the `...item` spread in `addNewItemLocally` (`useMenuStore.ts`) so they only apply when not explicitly provided.

### 2026-08-10 — shadcn made mandatory; initial CLI setup; component audit
- **Decision**: project moves to a standards-first, incrementally-migrated "production level code" posture. Full rationale and the ongoing migration list now live in `CLAUDE.local.md` (gitignored, project-local Claude Code policy — not duplicated here).
- **Audit finding**: `src/components/ui/switch.tsx` and `scroll-area.tsx` are non-functional shadcn imitations — written in shadcn's exact file shape (`data-state`, `data-radix-*` attrs) but their required `@radix-ui/react-switch` / `@radix-ui/react-scroll-area` packages were never installed. `scroll-area.tsx` in particular has no real scrollbar/drag behavior, just an `overflow-auto` div.
- **Audit finding**: `src/components/ui/modal.tsx` (manual `createPortal`, not Radix `Dialog`) is the copy-pasted base for 18 separate modal files across menu/addon/orders/onboarding.
- **Audit finding**: `button.tsx` referenced `ring-offset-background` / `focus-visible:ring-ring` Tailwind utilities, but no `--background` or `--ring` CSS variable existed anywhere in the project — those classes were silent no-ops. Fixed as a side effect of the change below.
- **Change**: created `components.json` (shadcn CLI config: `style: new-york`, `baseColor: slate`, CSS variables on, aliases matching the existing `@/*` path setup) and added the standard shadcn token set (`--background`, `--primary`, `--border`, `--ring`, `--radius`, etc.) to `src/styles/index.css`, mapped from `DESIGN.md`'s existing palette for both light and dark mode. This is additive — none of the existing `--color-*` custom tokens were removed or renamed.
- **Still open**: no `@radix-ui/*` packages beyond `accordion`/`label`/`slot`/`tabs` are installed yet — the actual component migration (Modal → Dialog, real Switch/ScrollArea, etc.) is queued behind that `npm install`, per `CLAUDE.local.md` §2's priority list.

### 2026-08-10 — Auth/state-reset bug fixes
- **Fix (`LoginForm.tsx`)**: `onVerifyOtp` read `decoded.status` in a `console.log` one line before the `if (decoded && ...)` null-check on the same variable — a malformed/missing token would throw there, get swallowed by the outer `catch`, and surface to the user as "Invalid OTP" instead of the real cause. Removed that log (and the other leftover debug `console.log`s in this function) so the null-check is the first thing that touches `decoded`.
- **Fix (`LoginForm.tsx`)**: `handleResendOtp` didn't clear the `otp`/`otpError` state — a user could submit the previous (now-invalid) code against a freshly-resent OTP with no warning it was stale. Now clears both when a resend succeeds.
- **Fix (`LoginForm.tsx`)**: OTP length/format validation was a manual `otp.length !== 4` check; `schemas.ts`'s `otpSchema` existed but was never used (dead code, inconsistent with the mobile step's `zodResolver` pattern). `onVerifyOtp` now validates via `otpSchema.safeParse`.
- **Fix (`authService.ts`)**: removed the hardcoded `9818654444` / `1234` bypass entirely (`sendOtp`/`verifyOtp`) — it had no environment guard and shipped in the production bundle as a standing backdoor that minted a self-signed fake JWT client-side.
- **Fix (`axios.ts`)**: the 401 interceptor removed `user`/`isOnboardingComplete`/`status` localStorage keys that are never actually written anywhere (dead code left over from the original design in `blueprint/auth_architecture.md`), and never removed `refreshToken` at all. Now removes `token` + `refreshToken`, plus the persisted dashboard-store keys (`order-storage`, `restaurant-storage-v5`, `ustart-addon-storage`, `menu-editor-storage`) directly by key name — not by importing the store modules, since that would create a circular import back through their `api/*.ts` files into this file.
- **Fix (state reset — the main gap)**: `AuthContext.logout()` previously only cleared `token`/`refreshToken`; none of the four persisted Zustand stores (`useOrderStore`, `useRestaurantStore`, `useAddonStore`, `useMenuStore`) or the `draft_settings_*` sessionStorage keys were ever cleared, so a second person logging in on the same browser inherited the previous account's restaurant/orders/addons/menu-edit data. `logout()` is now the single teardown path: it resets all four stores (added a `reset()` action to `useAddonStore` and `useMenuStore`, which didn't have one) and sweeps `draft_settings_*` keys. `DashboardLayout.handleLogout` and `OnboardingLayout.handleLogout` had each duplicated that same sessionStorage sweep inline — both simplified to just call `logout()`.
- **New behavior, by design (not a bug fix)**: `useOnboardingStore` is deliberately *not* cleared by `logout()` — an in-progress signup must survive a logout/login from the same mobile number so the onboarding forms resume pre-filled. Instead, `AuthContext.initializeAuth()` now checks, on every new session, whether the persisted draft's `personalInfo.mobile` matches the just-authenticated user's mobile; if they differ (a different account on the same device), it resets the onboarding store. This replaced an equivalent but narrower check that lived in `OnboardingLayout`'s `useEffect` (only fired while that layout was mounted) — removed to avoid two competing reset triggers.
- **Fix (silent expiry)**: the auto-logout `setTimeout` in `AuthContext` (fires when a token's `exp` is reached while the tab is open) now shows a `sonner` toast ("Your session has expired...") before logging out, instead of silently redirecting with no explanation.
- **Still open, not touched this pass**: `catch (error: any)` / `getErrorMessage(error: any, ...)` losing type safety is a codebase-wide pattern, not unique to auth — left alone as out of scope. The `alert()` in `useAddonStore.submitChanges` (same tech debt already flagged for the menu store) was spotted but not fixed — unrelated to this pass's login/state-reset scope.

### 2026-10-19 — Post-approval restaurant setup (`/grow-with-ustart/complete`) fixes + new outlet data
- **Root cause of "no restaurant data after approval"**: the access token in hand after approval was issued while the brand was `APPROVAL_PENDING`, so it carried no `brandId`/`restroId`. `Verification.tsx` only updated `status` in context and navigated, never refreshing the token; `CompleteSetup`'s shared `Promise.all` then died on `GET /restaurants/associated-users` ("Either brandId or restroId must be available") and discarded the restaurant list too. Separately, `RestaurantCard`'s "View / Modify Details" button only rendered for `APPROVAL_PENDING`/`ACTION_REQUIRED`, so it disappeared once the restaurant became `APPROVED_BUT_MENU_PENDING`.
- **Fix**: `AuthContext` gained `refreshSession()` (reuses `refreshAccessToken` + `initializeAuth`; the backend rebuilds claims from the DB on refresh). Called by `Verification` before navigating on approval, by `CompleteSetup` after adding an outlet and after a single↔multi `updateBrand` (the token only carries `restroId` for single-restaurant brands). `CompleteSetup` now fetches with `Promise.allSettled`. The card's edit button also shows for `APPROVED_BUT_MENU_PENDING`.
- **Fix (single/multi switch)**: `AddRestaurantForm` no longer calls `setIsMultipleRestro(true)` after every save — that put a single-branch partner into "multiple" mode after one outlet and blocked "Move to Menu". The backend now only flips the brand to multi at 2+ restaurants.
- **New outlet data**: per-outlet FSSAI number (14 digits, unique) + expiry date and a dining menu (required for dine-in) in `outletSchema` (shared by `AddRestaurantForm` and `EditRestaurantModal`); GSTIN optional, format-checked; Google-map link removed from `RestaurantRequestDTO`. Dining menu uses the new shared `common/MenuImagesPicker.tsx` (rather than a 3rd/4th copy of the delivery-menu block) and the new `restaurant_dining_menu` upload type.
- **Setup lock**: `Restaurant.isSetupLocked` (from the API) marks the restaurant created during single-branch registration while the brand is in setup. Its registration data (name, address, location, cuisines, food types, images, menus, serving options, FSSAI, POS, timings) is read-only: `EditRestaurantModal` wraps those sections in a disabled `<fieldset>` (`LockedSection`) and never sends them; `RestaurantCard` disables the inline serving toggles and hides delete; `BulkScheduleModal` shows it read-only and excludes it from validate/save. The backend rejects the same fields, so the UI is a mirror, not the enforcement.
- **i18n/dark mode**: new strings in `en`/`hi`; the hardcoded "Fetching your restaurants..." / fetch & setup error toasts in `CompleteSetup` moved to `t()`. `dark:` variants added on new/edited markup only (onboarding still force-locks light mode per `CLAUDE.local.md` §4).
- **Correction (later 2026-10-19) — `restroId` in the JWT means access level, not single/multi**: the backend now issues `user.restroId` only to outlet-level users (associated managers); brand owners of single- AND multi-restaurant brands get `brandId` only (backend `V13` + `buildAuthMetadata` change). The earlier note above that "the token only carries `restroId` for single-restaurant brands" is no longer true. `useAddons.isOutletUser = !!user.restroId` is now correct as-is; the `refreshSession()` calls after single↔multi changes remain useful for the `isMultipleRestro` claim. Root cause it fixes: single-restaurant owners were blocked from creating menu categories/add-ons ("Individual restaurants cannot manage brand categories").
- **Fix (later 2026-10-19) — menu step "Finish & Complete" called the wrong endpoint**: `UploadMenu.handleFinalSubmit` called `onboardingService.completeOnboarding()` (`POST /restaurant-onboarding/onboard-complete`, the one-time registration submit), which the backend always rejects after registration ("Onboarding has already been completed for this account"). Going live is `POST /api/v1/brands/activate` (`APPROVED_BUT_MENU_PENDING` → `ACTIVE`; needs ≥1 active category and active dishes on every outlet; returns an ACTIVE access token) — new `onboardingService.activateBrand()`. Now navigates to `/dashboard` on success; toasts moved to `t()`.
- **Known, not fixed here (tracked in ustart-backend `docs/ARCHITECTURE_REVIEW.md` M9)**: `EditRestaurantModal` re-sends kept image entries as the presigned URLs the detail API returned, not S3 keys. Also: the card's inline DINE-IN toggle for a non-locked outlet has no dining-menu upload, so enabling dine-in there is rejected by the backend until photos are added via "View / Modify Details".

### 2026-10-20 — Onboarding cuisine chips showed ids while searching
- `RestaurantInfo.tsx`'s cuisine multi-select resolved selected labels from `cuisineOptions`, which only holds the current search's results (the query key includes the search term). Searching therefore dropped every selected cuisine not in the new results, and its chip showed "Selected (ID: x)".
- Fix: a component-level `selectedCuisineNames` (id → name), filled in the select's `onChange` from the picked options' labels rather than synced from query results in a `useEffect` (an effect would cost an extra render per results page). Selected chips are a pure `useMemo`: cached name, then the current results, then a fallback. Unknown ids fall back to the i18n key `onboarding.restaurant.about.cuisineSelectedFallback` instead of a hardcoded English string.
- Known limit: the cache is in-memory only. On a page reload with a resumed draft, a selected cuisine that isn't in the current results shows the fallback. Fixing that needs the names persisted with the draft or a fetch-by-ids API.

### 2026-10-20 — Mandatory-field asterisks across onboarding + menu
- New `src/components/ui/required-mark.tsx` (`<RequiredMark />`: red, `aria-hidden` asterisk). Use it after a mandatory field's label text instead of hand-typing `*`. `LocationPicker` takes `required`, and the duplicated `FloatingInput` helpers in `AddRestaurantForm`/`EditRestaurantModal` take `required` too. They destructure it so it never reaches the `<input>`, where native validation bubbles would compete with the zod messages.
- The source of truth for what's marked is the zod schemas (`onboarding/schemas.ts`, `validations/outletSchema.ts`, `validations/menuSchemas.ts`), plus `ManagerDetails`'s own `validate()`. Fields that are only conditionally required are marked only where their section renders conditionally (signatory details, company name, dining hours/menu, bank "other" fields). Unlabelled address inputs keep their existing `placeholder + " *"` convention.
- Mismatch found, not fixed: `ManagerDetails`' add-manager modal requires only name + mobile, but `outletSchema`'s refine requires name, mobile, email and WhatsApp for a new (non-picked) manager. A manager saved without email/WhatsApp then fails the outlet submit with "All manager details are required".

### 2026-10-20 — "Copy to all days" for onboarding timings
- `DayScheduleEditor`'s `cards` layout (used only by `RestaurantInfo`'s Restaurant/Dining Timings) has a per-day "Copy to all days" button: that day's slots are cloned onto all 7 days and every day is set open. The partner then unticks closed days. Copying only onto already-open days was rejected, because the default schedule starts all-closed and the button would then do nothing on first use.
- The `list` layout (post-approval `BulkScheduleModal`) is unchanged.

### 2026-10-20 — Served cities: + Noida, Ghaziabad (Uttar Pradesh); Delhi's state is "Delhi"
- `CITY_STATE_MAP` (`onboarding/schemas.ts`) is now the single served-city list, with `SERVED_CITY_OPTIONS`/`SERVED_STATE_OPTIONS` derived from it. The onboarding Primary Address and the post-approval outlet forms both use it; the outlet forms previously hardcoded Gurugram/Haryana only. In the outlet forms, picking a city now sets its state.
- The backend resolves the city by name only (`AddressUtils.resolveCityFromAddress`, address segment 4), so every key must exist as a `city.name` row. Noida and Ghaziabad rows must be added to the DB before those cities can onboard. The state text is never matched, so showing "Delhi" instead of the DB's "New Delhi" is safe.
- `INDIAN_STATES` (Registered Address) lists "Delhi" instead of "New Delhi". `STATE_TO_SERVED_CITY` still accepts both, so drafts saved with "New Delhi" keep working.
- Not changed: an outlet created earlier with state "New Delhi" keeps that text until its city is re-picked in the edit modal.

### 2026-10-20 — Uploaded images visible in RestaurantInfo's upload boxes
- The delivery and dining menu boxes render picked pages as thumbnails inside the box, plus an "Add Page" tile, via the new `common/UploadedImageTiles.tsx`. Previously they showed only file-name chips below the box. The tiles are fixed-height in one scrolling row, so the box keeps its size. While the box holds images, clicking it no longer opens the file picker; only the "+" tile does.
- The dish/brand image box previews the cropped image (16:9). "Change" now reopens the picker directly; before, it cleared the image and needed a second click.
- Not `MenuImagesPicker`: that one has its own empty state and a 2MB limit the onboarding boxes don't apply.
- String values render as images only when they're loadable URLs; bare storage keys fall back to a file-name tile/chip.
- File inputs now reset after each pick, so a removed file can be re-added.

### 2026-10-20 — Click-to-expand image preview (first shadcn Dialog)
- `common/ImagePreviewDialog.tsx` shows an uploaded image full size. It opens from `UploadedImageTiles` thumbnails and from RestaurantInfo's dish/brand preview. It's built on shadcn `Dialog` (needs `npx shadcn@latest add dialog`), the first real Radix dialog in the repo, rather than the custom `modal.tsx`.
- Gotcha: React bubbles synthetic events from portal content up the component tree. The dialog therefore stops click propagation at its root, otherwise a click inside it would reach the upload box's onClick and reopen the file picker.

### 2026-10-20 — Brand logo (square) split from outlet image (16:9)
- Onboarding `aboutRestaurant` has two image fields (backend contract change, see ustart-backend `docs/CHANGELOG.md`). `dishImage` is the 16:9 outlet image, single-branch only. `brandLogo` is a square logo, multi-branch only. Exactly one is required by `hasMultipleBranches`, in both `getAboutRestaurantSchema` and the backend `OnboardingValidator`. RestaurantInfo's image box switches field and crop aspect by branch type, and `finalizeAboutSubmit` clears the other field. `AboutRestaurant.tsx` sends only the matching field, because an empty string would make the backend mint a presigned URL for "".
- Post-approval outlet forms (`AddRestaurantForm`/`EditRestaurantModal`) now crop the outlet image to 16:9 with `ImageCropModal`. The 1MB limit is checked on the cropped file.

### 2026-10-20 — Stuck on Verification after approval until re-login
- Cause: `useOnboardingStore.isEditing` is persisted in sessionStorage. It's set by "Edit Application" and was cleared only by a completed edit submit (`reset()`) or by logout. After an abandoned edit it stayed `true`, and `OnboardingLayout` skips its "approved → /complete" redirect while `isEditing`. So Verification stayed up across refreshes, and only logout (which resets the store) fixed it.
- Fix: the approved redirect ignores `isEditing` and clears it, and Verification clears `isEditing` on mount, since being there means the partner isn't editing. While the status API reports an approved status, Verification keeps its loader up until the refreshed token routes away. It used to render a stopped timer and an enabled Edit button meanwhile.
- "Edit Application" is enabled only for `APPROVAL_PENDING`/`ACTION_REQUIRED` and `!isEditLocked`. An approved mapping reports `isEditLocked=false`, which made Edit look available and open an empty form. The button labels are now i18n keys.

### 2026-10-20 — shadcn CLI needs the `@/*` alias in the ROOT tsconfig.json
- `npx shadcn add dialog` wrote `./@/components/ui/dialog.tsx` (a literal `@` folder at the repo root) with `import { cn } from "cn"`, because the CLI reads path aliases from the root `tsconfig.json`, which only had `references` and no `compilerOptions.paths`. Vite/tsc were unaffected (they use `vite.config.ts` / `tsconfig.app.json`).
- Fix: added `baseUrl` + `paths: { "@/*": ["./src/*"] }` to the root `tsconfig.json` (it compiles nothing, so build output is unchanged). Note: `CLAUDE.local.md` §1's "no changes needed to tsconfig" was wrong on this point.
- Lesson: after any `shadcn add`, check the file landed in `src/components/ui/` and imports `cn` from `@/lib/utils`.

### 2026-10-20 — Outlet image always required; brand logo added for multi-branch
- Rule revised: the 16:9 outlet image (`dishImage`) is collected for every brand; a multi-branch
  brand ALSO uploads a square `brandLogo` (the first version asked for only one of the two).
  Backend `OnboardingValidator`/`createBrand` changed to match.
- The pick→crop→preview→expand box was extracted from `RestaurantInfo` into
  `components/common/CroppedImageUpload.tsx`, since it's now rendered twice (two fields).
- **Lesson:** `npx shadcn add dialog` wrote `import { cn } from "cn"` into `dialog.tsx` even though
  `components.json` aliases `utils` to `@/lib/utils` — fixed by hand. Check the imports of every
  CLI-generated component file before assuming it builds.

### 2026-10-21 — Unreadable disabled "Add/Save Category" buttons
- Menu `AddCategoryModal` and add-on `AddEditAddonCategoryModal` submit buttons used
  `disabled:opacity-50` with white text (orange fade ≈1.4:1 contrast, navy fade ≈3:1), so the label
  was barely visible until a name was typed. Replaced with a solid grey disabled style
  (`disabled:bg-slate-200 disabled:text-slate-500` + dark variants).
- **Lesson:** don't fade white-on-colour buttons with opacity for the disabled state; swap to a
  solid muted background with dark text. White on `--color-secondary-orange` (#ff9f43) is
  low-contrast even when enabled (~2:1) — worth revisiting for orange CTAs generally.

### 2026-10-21 — Onboarding menu: collapsed category sidebar couldn't be reopened; bigger Add Category
- `UploadMenu.tsx` desktop toggle lived inside the sidebar wrapper. Collapsed (`md:w-0`), it was
  (1) mostly at negative x, clipped by the row's `overflow-hidden`, and (2) painted under the main
  area: the wrapper's `transform` class makes it a stacking context, and with `md:z-auto` the later
  sibling paints on top. Fix: wrapper `md:z-20`, button `-right-10` when closed. Added aria-labels
  (`dashboard.menuEditor.hideCategories/showCategories`, en+hi).
- **Lesson:** an absolutely positioned child of a transformed element can't out-stack later
  siblings via its own z-index — the parent's z-index decides.
- `CategorySidebar` "Add Category" button enlarged (10px → text-xs, bigger padding, resting border).
  Shared with the dashboard menu editor, so it changed there too.

### 2026-10-21 — Add Item: failed Save gave no visible feedback
- `AddItemPage` (used by the onboarding menu step and the dashboard) showed Zod errors only inline
  next to each field; the Save button is at the top, most fields are far below, and the
  scroll-to-first-error relies on `document.getElementsByName`, which misses fields without a
  `name` (category, food type, AI-image declaration). A failed Save looked like a hung button.
- Added an error-summary note (`role="alert"`) right under the header, listing every message,
  derived from the `errors` state so it shrinks as fields are fixed. New key
  `dashboard.menuEditor.addItem.validation.fixBeforeSave` (en/hi).

### 2026-10-21 — Menu item tax: free number → GST slab dropdown
- New `MenuEditor/TaxRateSelect.tsx` (Exempt / 5% / 18%) replaces the number inputs in
  `AddItemPage`, `AddEditItemModal` and `MenuItemCard`'s inline tax edit; `formatTaxRate` shows
  "Exempt" for 0 in the card's price breakdown. "Exempt" is display-only — `taxAmount` is still sent
  as a number (0), so no backend/schema change. A legacy rate outside the slabs (e.g. 12) is kept
  as an extra option so opening an old item never silently changes its tax.
- Zod `taxAmount` (0–100) left as-is on purpose, so existing legacy-rate items still validate.
- Keys: `dashboard.menuEditor.taxExempt`, `taxSelect` (en/hi).

### 2026-10-21 — Spice level "Sweet" couldn't be saved (frontend/backend contract mismatch)
- UI sent Sweet=-1, Mild=1, Medium=2, Hot=3; Zod allowed 1–3 (Sweet always failed); backend
  `mapSpiceLevel` did 1→SWEET, 3→SPICY, else MODERATE (so Mild was stored as SWEET); the items list
  mapping never read `spiceLevel` back, so editing reset it to the default and overwrote it on save.
- Now 1:1, 0–3 ↔ SWEET/MODERATE/SPICY/VERY_SPICY. Contract lives in
  `MenuEditor/spiceLevel.ts` (values, label keys, `spiceLevelFromApi`); backend both
  `MenuItemServiceImpl`/`MenuAddOnServiceImpl.mapSpiceLevel` updated. `menuApi` uses `?? 1`, not
  `|| 1`, since 0 is valid.
- **Lesson:** any `|| default` on a numeric field breaks the moment 0 becomes a real value.
- Existing rows saved as "Mild" before this hold `SWEET`; they can't be told apart from real Sweet
  items, so they'll show as Sweet until a partner re-picks the level.

### 2026-10-21 — Review Changes card showed codes/keys instead of text
- `ModifiedItemCard` printed stored enum codes (NON_VEG, DINE_IN, SEMI_SOLID, CHEFS_SPECIAL,
  TREE_NUTS…), used i18n keys that didn't exist (`common.yes/no`,
  `frostingOptions.fresh/preFrosted` — so the key path itself rendered), hardcoded English labels
  (Tags, Calories, Timing, "Avail. …"), and showed the single-outlet stock key as "default".
- New `MenuEditor/menuLabels.ts`: code→i18n-key maps reusing AddItemPage's option keys, plus
  `enumLabel`/`enumListLabel` (drops NONE_OF_THESE; unknown codes humanized, never raw) and
  `yesNoLabel`. Added `common.yes/no` and `dashboard.menuEditor.review.allDay/availAllDay/
  availStart/availEnd` (en/hi).
- **Lesson:** a missing i18n key renders its path as visible text — check new `t()` keys against
  the locale JSON (scripted key check) rather than eyeballing.
- Left as-is: " ppl"/" pcs" unit suffixes (hardcoded English abbreviations).

### 2026-10-21 — Onboarding menu "Save Changes" / "Finish & Complete" failures were silent
- `useMenuStore.submitChanges` caught every error, showed a generic `window.alert` (banned by
  CLAUDE.local.md §3) and resolved normally — so UploadMenu's Finish & Complete went on to
  `POST /brands/activate` with the menu unsaved, and the backend's error message was never shown.
- Now returns `Promise<boolean>`, shows `toast.error` with the backend message
  (`getErrorMessage`, fallback `dashboard.menuEditor.submitFailed`), and Finish & Complete stops on
  `false`. Creates use `Promise.allSettled`; successfully created items leave `updatedItems` even on
  partial failure, so a retry no longer duplicates them (POST isn't idempotent).
- Also fixed: `createMenuItem` used `taxAmount || 5`, turning "Exempt" (0) into 5%.
- **Known, not fixed:** `createMenuItem` sends `isAvailable: true` regardless of the
  schedule picked in Add Item, and never sends `nutritionalInfo`.

### 2026-10-26 — Add outlet: "Same as brand" for PAN, cuisines and timings
- `AddRestaurantForm` (create mode only) has unticked "Same as brand" checkboxes
  (`common/SameAsBrandCheckbox`, shadcn `Checkbox`) for PAN, cuisines and a new "Opening Hours"
  row. Ticked fields are omitted from `POST /api/v1/restaurants` and `panSameAsBrand` /
  `cuisinesSameAsBrand` / `timingsSameAsBrand` are sent; the backend copies the brand's values
  once (no live link) and creates the outlet's schedule from the brand's hours.
- **No FSSAI checkbox, on purpose:** each outlet's FSSAI number is unique in the DB and the
  single-branch onboarding outlet already holds the brand's number, so copying would always fail.
- Brand values for the previews come from `GET /api/v1/restaurant-onboarding`, best-effort: it
  only answers for the user who onboarded the brand; others see "brand's details will be used".
- PAN/cuisine rules moved to object-level zod refines with `when: () => true` - zod 4 otherwise
  skips object refines while any field is invalid, which would hide those errors.
- PAN input is `readOnly` (not `disabled`) when ticked: RHF drops disabled values from submit data.
- `CompleteSetup.onAddSuccess` now fetches the new outlet's schedule, so a copied schedule shows
  as verified right away.
- **Lesson:** never round-trip `src/locales/hi/translation.json` through `JSON.parse`/`stringify` -
  it contains duplicate keys and a round-trip silently drops/reorders them. Insert new keys as text.

### 2026-10-26 — Menu item variants row
- Clicking a menu item card toggles `MenuEditor/VariantRow` under it: a horizontally scrollable
  row with the item itself first ("Main", opens the existing edit modal), then its variants, then
  a dotted "+ Add variant" card (hidden for outlet-level users - `user.restroId` - who can only
  change availability). The card ignores clicks on its own controls and on portal content (React
  bubbles modal clicks up to the card even though they aren't inside it in the DOM).
- A variant is a full item of its own on the backend (`originalProductId` on `POST /menu/items`,
  one level deep; deleting a parent deletes its variants). No backend change was needed.
  **Product decision:** tax is NOT locked to the parent - it's prefilled like every other field
  and stays editable.
- Add/edit happens on the full `AddItemPage`: `?variantOf=<parentId>` prefills everything from the
  parent except name, price and image; `?editVariant=<id>` edits one. Saved items are loaded via
  the new `fetchMenuItemDetail` (the list API omits allergens, frosting, serves, portion, weight,
  nutrition, timings), with pending local edits applied on top.
- Editing a saved variant queues **only the changed fields**, and never the image unless a new
  file was picked: the form holds the image's display URL, and sending it back would replace the
  stored key (the backend deletes the file it replaces); an unchanged availability window would be
  written brand-wide over outlet-specific timings.
- Store: the list mapping now keeps `productVariants` (it used to drop them); new variants live
  only in the `updatedItems` overlay (not in `cat.items`, not counted in `itemCount`);
  `updateMenuItem` finds nested variants (`store/menuItemLookup.ts`). `submitChanges` creates new
  parents first, then variants with the parent's real id; a variant whose new parent failed stays
  queued, and one whose parent succeeded is re-pointed at the real id for the retry.
- Not in this change: deleting a queued variant before Review, per-variant customizations, the
  default-variant flag, and removing a saved variant's image.

### 2026-10-26 — Edit + Manage customizations for items and variants
- Every card in `VariantRow` (base item and each variant) now has **Edit** and **Customize**.
  Edit opens the full prefilled `AddItemPage` for the base item too (`?edit=<id>`, was
  `?editVariant=`; product decision: same form for item and variants), queued for Review.
- **Customize** opens `MenuEditor/CustomizationPanel` (shadcn `Sheet`, right side, full height):
  one tab per saved row (base + variants), categories first, then options inside each
  (`CustomizationGroupEditor`): category name, min/max choices (mandatory is derived from
  min > 0 - backend rule), active; option name, +₹ price, active, pre-selected.
- Saved by the panel's own Save, not Review (product decision): all rows in one transaction via
  `PUT /api/v1/menu/item-groups/{parentId}` (`api/customizationApi.ts`). Each row is sent as
  `{ id, customizationGroups }` only, so nothing else about the item changes. **Gotcha:** a sent
  `variants` list deletes any saved variant missing from it - the save always lists every variant
  returned by the read. Unsaved items/variants (temp ids) can't be customized until published.
- "Same as base item" on a variant tab copies the base's categories/options with ids stripped
  (`copyGroupsAsNew`), replacing the variant's own after a confirm dialog; unticking restores what it
  had. The copy is then the variant's own (prices etc. editable). Backend matches id-less entries by
  name, so a copied name the variant already had updates that entry instead of duplicating it.
- Client validation (`validateRowGroups`) mirrors the backend's ItemGroupValidator; problems are
  listed in the panel footer next to Save, not only next to the fields.
- The confirm `Dialog` is rendered **inside** `SheetContent`: as a sibling it would count as a
  click outside the sheet.
- Needs `npx shadcn@latest add sheet` (uses the already-installed `radix-ui`).

### 2026-10-26 — Customization panel: aligned columns, option food type, image + description
- **Alignment bug:** each option row was its own grid with `auto` columns, so checkboxes/delete
  sized per row and drifted from the headings. Now one fixed template (`OPTION_COLS`) shared by the
  heading row and every option row, heading row padded by the option card's border+padding
  (`px-[11px]`); the category row's four cells each have a heading over an `h-10` control.
  **Lesson:** separate grids only line up if their column widths are fixed, never `auto`.
- Each option shows **food type tabs** (Veg / Non-veg / Egg, shadcn `Tabs`), defaulting to its
  item/variant's food type. Backend change (2026-10-26, no schema change): `foodType` on the option
  API, stored on the option's own `item_specifications` row; legacy options read back `null`, shown as
  the item's.
- "+ Additional details" link under each option opens `OptionDetailsDialog` (image + description,
  one modal - product decision). A picked image is uploaded on Done (`uploadMenuItemImage`) so the
  draft holds its key; `imageKey` undefined = unchanged, never echo the read's URL (backend would
  store it as the key and delete the file), `""` = remove. "Same as base item" doesn't copy images.

### 2026-10-27 — Option "Additional details" holds every optional DB field
- Product decision ("everything stored"): besides image + description, the modal now edits the
  option's in-stock flag, time window, and its own specifications row (serves, portion, weight,
  max qty, frosting, spice level, consistency, tags, allergens, nutrition).
  Tax (follows the item), discount (options aren't discounted) and the admin lock stay out.
  Packaging fee was added, then removed the same day (product decision: packaging is charged on
  the dish, not per option); it isn't sent, so an option's stored fee is left as it is.
- `api/optionExtras.ts` owns the type, read mapping (`optionExtrasFromDTO`), save mapping
  (`optionExtrasToNode`) and `hasOptionExtras`; `OptionDraft.extras` carries it, and
  `OptionExtrasFields.tsx` renders it inside `OptionDetailsDialog` (labels reuse addItem keys).
- Availability is sent on every save: the backend applies only what differs from the
  brand value, and a change applies to that option at every outlet (hint shown in the modal).
- Spice level always comes back set (column defaults to MODERATE), so `hasOptionExtras` ignores
  Mild; empty number fields are "unchanged", not 0. A half-filled time window blocks Done and is
  also a panel issue (`errors.optionTimes`).
- Backend needed the spec fields on options (2026-10-27, reuses `MenuItemRowWriter.applySpecUpdate`).

### 2026-10-27 — Add-on library rebuilt (replaces AddonEditor)
- Product decisions: new page from scratch at the same route (`/dashboard/menu/addons`); brand
  DEFAULTS only (no outlet, no dish - dish links stay in the dish form, outlet/dish prices on
  `/allocation`); full-page add/edit form (`/dashboard/menu/addons/new?group=` / `?edit=`); every
  stored field except discount (no API field); each form saves immediately; outlet users get a
  read-only list plus an in-stock box for their own outlet.
- Files: `api/addonLibraryApi.ts`, `hooks/useAddonLibrary.ts` (TanStack Query - no local draft to
  keep), `components/AddonLibrary/*`, `outlets/menu/AddonLibrary.tsx` + `AddonFormPage.tsx`.
  Specs/availability reuse `optionExtras.ts` + `OptionExtrasFields` (add-ons use the same field
  names); the image control is the shared `MenuEditor/ImagePickField.tsx`.
- Bugs in the old AddonEditor this avoids: it wrote outlet overrides whenever an outlet was picked
  in the header; edits forced packagingFees 0 and allDay true (wiping saved values); group CRUD
  failures were silent; Save used `alert()` and an all-or-nothing `Promise.all`; hand-rolled
  createPortal modal; dead `brandIdParam`.
- Gotchas: the add-on PATCH deletes the stored image whenever `itemImage` is present, so the image
  is sent only on a new upload or removal. The update ignores `addOnCategoryId`, so the form locks
  the group when editing. Logout drops the `addonLibrary` queries (AuthContext).
- Old files (AddonEditor page, components/AddonEditor/*, useAddonStore, useAddons, addonApi) are
  unused; the user deletes them, then AuthContext's `useAddonStore` import/reset goes too.
- 2026-10-27 fix: "Go to Add-ons" did nothing during onboarding. The menu sidebar is shared with
  `/grow-with-ustart/upload-menu`, and it linked to `/dashboard/menu/addons`, which
  `RequireOnboarding` bounces while the brand isn't ACTIVE. The library is now also mounted at
  `/grow-with-ustart/upload-menu/addons` (+ `/new`); `AddonLibrary/paths.ts` picks the base from
  the URL (same `/grow-with-ustart` check as the menu editor), and the group sidebar has a
  "Back to menu" link since onboarding has no dashboard nav.
- 2026-10-27 restyle ("should look the same as the menu editor"): AddonLibrary now copies
  MenuEditor's shell (top bar, collapsible w-72 sidebar + edge toggle, mobile slide-in/backdrop/
  floating button), AddonGroupSidebar copies CategorySidebar (count header, bordered add button,
  search, blue left-border selection), AddonList copies MenuItemList (action bar, big title with
  count, dashed empty state) and AddonCard copies MenuItemCard (reuses its now-exported
  `FoodTypeMarker`, badges, action buttons, existing menuEditor i18n keys). The menu's components
  themselves can't be reused - they read useMenuStore. Kept deliberately different: hover icons
  instead of CategorySidebar's hand-rolled dropdown, and a Checkbox instead of the fake `Switch`.
- 2026-10-27: add-on pages now fill the screen. `h-full` collapsed to the content because neither
  layout gives its content a definite height (onboarding's content area isn't height-bound at
  all - UploadMenu uses an explicit calc for the same reason). `paths.ts` now also returns
  `pageHeight`: `h-[calc(100dvh-4rem)]` under onboarding (h-16 header), `h-[calc(100dvh-5rem)]`
  in the dashboard (h-20 header); the sidebar and list scroll inside it.
- 2026-10-27: add-on form restyled to match AddItemPage (same header, two columns: Basic info /
  Media / Details | Pricing / Classification / Attributes, same field styles); its pieces are in
  `components/AddonLibrary/AddonFormFields.tsx`. Food-type tiles use static classes (AddItemPage's
  `border-${color}-600` is never generated by Tailwind, so its selected tile isn't highlighted);
  consistency is chips, not react-select. Packaging dropped from add-ons (product decision):
  `packagingCharges` is always sent as 0 on create and update, so a fee saved earlier resets on the
  next edit; the card no longer shows it.
- 2026-10-27: add-on base price is required and must be > 0 (product decision). The form shows 0
  as an empty field with the placeholder and rejects it on Save; the backend still allows 0, so
  this is enforced in the form only.
- 2026-10-27: old add-on editor removed - AddonEditor page, components/AddonEditor/* (5 files),
  useAddonStore, useAddons, addonApi (deleted by the user), plus the AddOnVariant / AddOnCategory
  types in types/menuTypes.ts and the store reset in AuthContext. Logout now just removes the old
  store's `ustart-addon-storage` localStorage key (axios.ts already did on session expiry), so
  browsers still holding its drafts don't carry them into the next account. The top-level
  `addons.*` locale block stays: AddItemPage and AddEditItemModal still use some of its keys.

### 2026-10-27 — Add-on linking in the customization panel
- Product decisions: link an add-on GROUP to a dish, then tick which of its add-ons that dish
  offers; each can get a dish price that applies at every outlet (no outlet-specific prices or
  stock here); variants "Copy from base item", the base item "Copy from…" another item of its
  category (incl. variants) - both copy links + special prices; one transactional Save.
- Backend: item-group nodes gained `addOns` (per-dish price / not offered, full state) next to
  `addOnCategoryIds` (ustart-backend 2026-10-27). Frontend: `api/addonLinks.ts` (drafts, read from
  the detail's `addOnCategories` + each group's library list, save fields, copy, validation),
  `RowCustomizations.addOnGroups`, `MenuEditor/AddonLinksEditor.tsx`, panel wiring.
- Gotchas: the detail's add-on `isActive` ANDs every level, so "not offered on this dish" is only
  read as such when the library has the add-on on (else it's shown "turned off in the library").
  Only add-ons that differ from default (special price or not offered) are sent. A typed price equal
  to the default counts as no special price. Copy sources come from `fetchCategoryItems` (first 100
  items) under the `addonLibrary` query key so logout drops them.

### 2026-11-02 — Growth screens wired to the backend (restaurant offers)
- All five growth screens (`outlets/growth/`) ran on mock data (`api/offersApi.ts`, fake delays up
  to 12 s). Now: `api/restaurantOffersApi.ts` + `hooks/useRestaurantOffers.ts` (TanStack Query,
  key prefix `restaurantOffers`, dropped on logout in `AuthContext`). Contract:
  `ustart-backend/docs/integration-docs/restaurant-offers.md`.
- Product decisions behind the wiring: the app never picks an offer type (the backend derives it
  from kind + `audience` 0/2); value grids are frontend constants (`growth/offerConfig.ts`); Deal of
  the Day is a one-day deal (now → 23:59:59 today); Quick Setup tiers are admin-defined backend
  bundles; no "your offers" list yet.
- `growth/offerPayloads.ts`: outlets come from the header picker (one outlet, or every outlet for
  "All Locations"); promo codes/names are generated (`FLAT50`, `PERCENT-20`, `ELITE-FLAT50`,
  `ELITE-PCT15`) because the screens have no such fields; payment types `ALL`; date-only values run
  00:00:00 → 23:59:59; percentage with no max sends cap = MOV (what the review shows).
- Bugs fixed while wiring: `isAbsolute` was inverted in every screen and in
  `PercentageDiscountReviewModal`; "today" used `toISOString()` (UTC → yesterday before 05:30 IST,
  which the backend rejects); Elite's percentage options reused the ₹ grid (up to "500%");
  hardcoded English toasts / "Off" / "Note:" / "Day(s)".
- `OfferReviewModal` / `PercentageDiscountReviewModal` moved onto shadcn `Dialog` (CLAUDE.local.md
  §1); their shared `ReviewDeal` type and `offerDays` live in `components/offerReview.ts`, because
  `react-refresh/only-export-components` is an error here and fails a component file that also
  exports helpers. `TierCard` owns its `TierCardSection` type now.
- Lint gotcha (react-hooks 7, `set-state-in-effect` is an error): a default selection (first deal,
  recommended bundle) is derived during render from the user's pick, not synced via setState in a
  useEffect.
- Quick Setup: bundle codes `standard` / `growth` / `max` keep their translated names; other codes
  show the admin's text (one language). Card looks are applied by position.
- Known gap: Quick Setup's step 1 (target customer) is still not sent anywhere — it wasn't in the
  mock either, and each bundle template carries its own audience. Decide whether to drop the step.
- Removed with the mocks: offer exports in `api/data/mockData.ts`, translation keys
  `flatDeals.reviewDialog.daysCount` (→ `offers.activation.daysCount_one/_other`),
  `dotd.configure.tabs.popular`, `quickSetup.step2.tiers.percentageLabel`. `api/offersApi.ts` is
  now unused and must be removed (`git rm`, run by hand).

### 2026-11-11 — My Offers page (active offers + history) at /dashboard/offers
- Why: restaurants could create offers but never see them. The sidebar's Growth → Offers link
  (`/dashboard/offers`) had no route; it now opens `outlets/offers/MyOffers.tsx`.
- Data: one `GET /api/v1/restaurant-offers` (`?restroId=` for one outlet, none for "All
  Locations" → every outlet the user can see), split in the browser by the backend's computed
  `status`: Active = LIVE + UPCOMING + PAUSED (live ending soonest first, then upcoming, then
  paused), History = ENDED (newest first, 20 at a time with "Show more"). No backend paging yet —
  ustart-backend ARCHITECTURE_REVIEW M25.
- Actions: Pause/Resume and End now → `PATCH /restaurant-offers/{id}` (`isActive` /
  `endingDateTime` = now as a local string; the backend clamps a late value to now). End now is
  hidden before an offer starts (backend refuses an end before the start) and asks first in
  `EndOfferDialog` (shadcn Dialog; AlertDialog isn't installed). Writes invalidate the
  `restaurantOffers` prefix, so the list refreshes after any create/enroll/activate too.
- Files: `components/offers/` (`ActiveOfferCard`, `OfferHistoryRow`, `EndOfferDialog`,
  `offerSummary.ts` — helpers live in a .ts file for react-refresh), API/hook additions
  (`fetchRestaurantOffers`, `updateRestaurantOffer`, `useRestaurantOfferList`,
  `useUpdateRestaurantOffer`), `RestaurantOfferDTO` widened to the fields the page reads,
  `dashboard.offers.myOffers.*` keys in en + hi.
- No usage/redemption numbers: offers aren't applied at checkout yet (backend M19).

### 2026-11-11 — BOGO Offers + Item Level Discount pages; menu discount and "all" fixes
- Why: the Customer Delighters cards "BOGO" and "Item discount" had no page or click handler.
  Routes `growth/customer-delighters/bogo` and `.../item-discount`.
- Both pages are **per outlet**: with "All Locations" they ask for one outlet (BOGO coverage and
  dish prices differ by outlet). Shared frame/tree in `components/offers/menu/`
  (`OfferMenuPageShell`, `OfferMenuTree` on the shadcn Accordion, `DishThumb`,
  `CategoryItemsState`, `offerMenuTree.ts`). Menu data via TanStack Query (`hooks/useOfferMenu.ts`,
  keys under `restaurantOffers`), not the menu editor's store — that store holds an unsaved-edit
  overlay these pages must not touch. A category's dishes load when it's first opened (Radix
  unmounts closed sections), 100 per category.
- BOGO (`components/offers/bogo/`): a toggle board for the outlet's one ongoing BOGO
  (`GET`/`PUT /restaurant-offers/bogo`). Opens with what's applied ticked; "Offer applied" chips
  show the saved state; a ticked category locks its dishes and sub-categories (sub-category ids are
  sent too); "Select all" = all dishes incl. later ones; nothing ticked + Save ends it. Rules are
  pure functions in `bogoSelection.ts`. Variants aren't listed (the rule is on the dish).
- Item Level Discount (`components/offers/itemDiscount/`): the dish's menu price discount at the
  outlet (user decision: no dates, not an offer, not in My Offers). ₹/% per dish, size variants as
  their own rows, edited rows highlighted, one Save = one PATCH per changed dish
  (`updateItemDiscount`); failed dishes stay edited and are named in the toast. Limits mirror the
  backend: ≥ 0, % ≤ 100, ₹ < price.
- Bug fixes found on the way:
  - The menu editor's charges-tab discount never saved: the backend had no field for it, and the
    app sent `discountAmount` and dropped the ₹/% flag. Backend now takes `itemDiscount` +
    `isAbsoluteDiscount`; `updateMenu` maps to them and the store always sends both together;
    the list's `isAbsoluteDiscount` is read (was hardcoded ₹).
  - Menu edits made under "All Locations" were sent with `restaurantId=all` → 500 "Invalid UUID
    string: all". The store now omits restaurantId for `ALL_LOCATIONS_ID` (= brand-wide edit).
- `fetchCategoryItems` gained an optional `restaurantId` (last param): without it a brand user
  gets the brand-wide price row, not the selected outlet's. The menu editor still doesn't pass it
  — a likely reason its prices don't follow the outlet picker; not changed here.

### 2026-11-11 — Menu editor: price & availability are per outlet, saved straight away
- Why: price and availability live per outlet (`menu_item_prices` / `menu_item_availability`),
  but the editor treated them as one value. The Stock tab was stuck: the list mapped availability
  to `inStock: { default }`, which no screen read (always "Out of stock"), and `updateMenu` deleted
  `inStock` before sending, so no stock change ever reached the API. Items also loaded without
  `restaurantId`, so a brand user saw brand-wide values whatever outlet was picked.
- Loading: the store passes the header's outlet (`menuOutletId()`, undefined for All Locations)
  to every item fetch, drops responses for an outlet that's no longer picked, and
  `reloadItemsForOutlet()` runs from `MenuEditor` on mount and on every outlet change.
  `inStock` now holds only the loaded outlet's value; All-Locations lists carry
  `availableRestaurantCount` / `restaurantCount` (backend `restaurantCount` added the same day).
- Saving (user decision): price, discount and availability **save immediately** from the card and
  never enter the review list (`hooks/useItemOutletSave.ts` → `patchItemOutletFields`, then
  `patchLoadedItem` updates the loaded item and any pending edit's baseline). Taxes are unchanged
  (still via review).
  - Stock tab (`StockControl`): one outlet = its switch; All Locations = "Available in X of Y
    outlets" + a switch for every outlet after `AllOutletsConfirmDialog` (shadcn Dialog; replaced
    the old custom Modal here). The category switch lists the category's dishes (100 max) and
    PATCHes each, so it covers dishes not scrolled into view.
  - Charges tab (`ChargesEditor`): one outlet = that outlet's values + Save; All Locations = no
    price shown, Edit opens price/discount at 0, sends only changed fields, confirms "all N outlets".
  - Prices are hidden under All Locations on the card and variant cards — dashboard only; the
    onboarding menu step reuses these components with no outlet and keeps the brand-wide price.
- Leftovers: price/stock edits saved in a session before this change can still sit in the review
  list; discard them once. The full "Edit item" form still sends price through the review list.
- Same day, follow-up: the variants row (opened by clicking a card) now follows the tab like the
  parent card — `VariantCardActions`: Stock → `StockControl`, Charges → `ChargesEditor`, Taxes →
  `TaxRateSelect` (queued for Review, like the parent), Edit/onboarding → Edit + Customize. Each
  variant has its own price/stock/tax rows (the list API nests variants built per outlet / per
  brand like their parents). Unsaved variants (temp id < 0) show "save it first" on Stock/Charges.
  `itemFinalPrice` moved to `MenuEditor/menuPrice.ts`, shared by both cards.

### 2026-11-11 — Route pages: retry failed downloads instead of showing the error page
- Pages are lazy chunks; a slow connection or a tab opened before a deploy (old chunk names gone)
  made the download fail → GlobalErrorBoundary. The old inline wrapper in `routes/index.tsx`
  reloaded once, but its "already reloaded" flag was cleared by a setTimeout that the reload killed,
  so after one reload every later failure that session went straight to the error page; it also
  reloaded on any error (incl. real bugs) and never retried in place.
- Now `src/lib/lazyWithRetry.ts`: only chunk-download errors are handled (`isChunkLoadError`);
  retry twice (0.5 s, 1.5 s), then reload once (`reloadOnceForNewBuild`, guard = timestamp in
  sessionStorage, 60 s window, storage errors tolerated); the loading screen (Suspense fallback)
  stays up meanwhile. Other errors still reach the error page. `main.tsx` handles Vite's
  `vite:preloadError` (shared JS/CSS chunk preload) with the same guarded reload.
- Not covered: a page that crashes while its *data* is loading (e.g. reading an undefined API
  field) — that's a bug in that page and needs its own loading state.

### 2026-11-12 — Offer page tweaks: item-discount variants, Flat Deals dates, Elite label
- **Item Level Discount:** a dish's variants now sit in an always-open, indented and bordered sub-list ("Variants (n)") under the dish, so they don't look like separate dishes (user choice: no toggle). The old `md:pl-10` indent showed only on wide screens; the sub-list container now does the indenting.
- **Flat Deals:** the date pickers now block what the backend would reject: start `min` = local today, end `min` = start + 15 days (`minOfferEndDate` / `MIN_OFFER_DAYS` in `offerPayloads.ts`, using local-date arithmetic). The zod 15-day check stays for typed-in dates. Its message said "more than 15 days" although exactly 15 passes; it now says "at least" (en/hi).
- **Elite Exclusive:** the duration chip now reads "Minimum: 15 Days" (it said "Recommended", but 15 days is a hard rule). The locale key is still `recommendedDuration`, to avoid churn.
- **Not changed:** Percentage and Elite still compute their own `minEndDate` with `toISOString`. That gives the right date in IST, because the date-only string parses as UTC midnight, but it could switch to `minOfferEndDate` later.

### 2026-11-12 — Outlet Schedule page, live outlet status, pause and holidays
- **Backend:** `/api/v1/outlet-status` (see backend `docs/integration-docs/outlet-status.md`). The status is computed per request from the weekly hours, holidays and pauses: `OPEN | CLOSED_BY_SCHEDULE | PAUSED | ON_HOLIDAY | NOT_LIVE | NO_SCHEDULE`, plus `closesAt`/`opensAt`. It's never pushed, so status queries re-fetch every 60 s.
- **Data:** `api/outletStatusApi.ts`, `hooks/useOutletStatus.ts` (prefix `OUTLET_STATUS_KEY`, removed at logout). Every write invalidates the whole prefix. Hours still use the existing `/schedules` API (`useOutletSchedule`, `useSaveScheduleDay`, which PATCHes one day).
- **Header and home:** `components/OutletStatus.tsx` is rewired; the mock `useOutletStatus`, `getOutletStatus`/`updateOutletStatus` and `MOCK_STATUSES` are removed. The compact status now shows on every page, home included, still `lg`-only. Under "All Locations" it shows counts from `/summary` plus a "Manage schedule" link.
- **Toggle rules** (`components/OutletSchedule/OutletToggle.tsx`):
  - OFF while open: confirm, then pause until the current hours end.
  - ON while paused: resume.
  - ON during a holiday: confirm, then end the whole holiday.
  - Disabled otherwise.
  - The switch and its dialog sit in a `<span>` that stops click propagation. It can't go on the fake `Switch` itself, whose own `onClick` a passed one would *replace* (the props spread comes after). React portals also bubble through the component tree.
- **Outlet Schedule page** (`/dashboard/status`, path kept; the sidebar label is now "Outlet Schedule"):
  - weekday cards (user choice: weekdays, not dates);
  - a day panel that edits that weekday through the onboarding `DayScheduleEditor`, passing a one-day array (list layout, so there's no copy-to-all);
  - an "Add a Holiday" switch that opens `HolidayForm` (datetime-local inputs);
  - a Holidays tab with an upcoming list plus a collapsible History (Accordion, loaded when opened).
  - "All Locations" shows `OutletListSidebar` (server-side search, paged, a toggle per row), laid out like the menu editor's sidebar.
- **Holiday rules** (`holidayRules.ts`, mirrors the backend's `HolidayRules`): 2 h to 30 days, not in the past (1 minute of grace), start and end within the current year. The inputs' `min`/`max` also limit dates to this year.
- **Reused:** `AllOutletsConfirmDialog` gained optional `confirmLabel`/`cancelLabel`, with defaults unchanged. `scheduleValidation.ts` gained `validateScheduleDay` for checking a single day.
- **Not done:** the `statuses` and `loading.status` fields in `useRestaurantStore` are now unused (pre-existing; left in place). The fake `switch.tsx` is still used; replacing it needs `npx shadcn add switch` (CLAUDE.local.md §2).

### 2026-11-12 — Outlet Schedule follow-up: save error, fixed weekday order, holidays moved, Copy from
- **Save error** ("Key (restro_day_id, start_time)=(19, 09:00:00) already exists"): a backend bug, not a frontend one. Hibernate inserted the new slots before deleting the old ones, so a slot that kept its start time hit the unique key. Fixed in `RestroScheduleServiceImpl.updateSchedule` (flush the deletes first); the backend also rejects overlapping slots with a 400 now.
- **Day cards** are a fixed Sunday → Saturday row (`WEEK_ORDER`), not "next 7 days from today", because hours repeat per weekday. Today is still selected first and tagged. Sunday-first matches the onboarding editor and the API's `dayOfWeek`.
- **Holidays** moved off the Schedule tab: the switch in `DayHoursPanel` is gone, and the Holidays tab has an "Add Holiday" button that opens `HolidayForm` (start/end date and time, now with Cancel). Defaults run from the next full hour for 2 hours. `weekFromToday`/`nextDateOf` were removed, since nothing uses them now.
- **Copy from** in edit mode: a native `<select>` of the other weekdays with their saved hours. Picking one copies that day's open/closed state and slots into the draft (cloned); nothing saves until "Save hours". It's a native select, the same as `DayScheduleEditor`'s "Copy schedule from" bar, because no shadcn `Select` is installed (that needs `npx shadcn add select`).

### 2026-11-12 — Weekday card arrows; shadcn Select for "Copy from"
- **Arrows:** `WeekdayCards` has permanent ‹ › buttons on both ends, because overlay scrollbars (macOS, touch devices) are often invisible. Each button is enabled only when there are more cards that way: `onScroll` and a `ResizeObserver` update the state, and the observer's first callback gives the initial state, so the effect never calls `setState` directly (react-hooks `set-state-in-effect`). The selected card (today) is scrolled into view on mount with `block: "nearest"`, so the page doesn't jump.
- **Select:** "Copy from" uses the newly added shadcn `Select` (`components/ui/select.tsx`). It's kept at `value=""` so it works as a picker: the placeholder comes back after each copy.
- **Lesson (again):** `npx shadcn add select` wrote `import { cn } from "cn"`. It's now `@/lib/utils`, matching dialog/tabs/accordion. `checkbox.tsx` and `sheet.tsx` still import from `"cn"`; they build because the CLI also added the `cn` package to `package.json`, but they're inconsistent. Left as they were.

### 2026-11-12 — Header "Create Offer" opens Quick Setup
- The home-page header's "Create Offer" button had no `onClick`. It now goes to `/dashboard/growth/quick-setup` (user request).

### 2026-11-12 — Outlet Info page (cards, outlet detail and edit, add outlet, POCs, bank accounts)
- **Routes** (`/dashboard/info`, which was Coming Soon):
  - `info`: with **All Locations**, cards showing status, full address and commission plan, plus "Add Outlet" (hidden for outlet-level logins); with **one outlet**, its details.
  - `info/:restroId`: an outlet's details.
  - `info/new`: full-page `AddRestaurantForm`.
  - `info/:restroId/edit`: full-page edit.
- **Data:** `api/outletInfoApi.ts`, `hooks/useOutletInfo.ts` (prefix `OUTLET_INFO_KEY`, cleared at logout).
  - The commission plan is the brand's active PERCENTAGE assignment (`/tiers/assignments`) joined with `/tiers` for the %.
  - Cuisine names come from one `getCuisines({size: 200})` call, under key `['cuisineNames']`. Not `['cuisines', …]`: the form's infinite search query uses that prefix, and the two query types would collide.
- **Components:** `components/OutletInfo/`: `OutletCards`, `OutletDetailView`, `InfoSection`, `StatusChip`, `PocSection` / `PocFormDialog`, `BankSection` / `BankFormDialog`, `FormField`.
- **`AddRestaurantForm` opt-in props** (onboarding is unchanged by default):
  - `showBankSection` (bank accounts are managed separately on the dashboard);
  - `showManagerSection` (when hidden, no manager fields are sent: the PATCH re-runs manager reassignment whenever `isUserManaging` is sent);
  - `showLimits` (four limit fields in the schema, with min ≤ max checks);
  - `confirmBeforeSave` (a promise answered by a shadcn confirmation dialog).
  - Edit mode now loads the outlet's current photos into the shared outlet-store previews. Before, it never did, so removing a photo by index went to the wrong one.
  - I added dark-mode classes to the form's section shells and inputs. Inner onboarding pieces (`LocationPicker`, `MenuImagesPicker`, `FoodTypeSelector`, react-select) are still mostly light-only: a known gap, now visible in dark mode on the dashboard.
- **User decisions:**
  - An outlet edit, or a PRIMARY bank change, sends an ACTIVE outlet to `UPDATE_APPROVAL_PENDING`, and it goes offline until approved, so both ask for confirmation first.
  - Contacts and SECONDARY bank changes never change the status.
  - The brand logo is read-only on the outlet page.
  - Limits are partner-editable.
- **Found and fixed:** both edit flows sent unchanged images back as their 15-minute presigned URLs, and the backend stored those URLs in place of the S3 keys, so photos broke after an edit. The old `EditRestaurantModal` did this for menu lists. Fixed on the backend with `S3Service.toKey`.
- **Bank form:** the account number is typed twice, because a wrong digit sends payouts to someone else. It's never shown in full (last 4 only).

### 2026-11-12 — Commission plan picker, Brand Details, editable/enlargeable image boxes
- **Commission plan:** `CommissionSection` and `CommissionPlanDialog` (shadcn Dialog) appear on every outlet page and in Brand Details.
  - Only PERCENTAGE plans are offered (`/tiers` filtered); saving calls `POST /tiers/assign`.
  - One plan covers every outlet of the brand.
  - Change is shown only to brand-level logins while the brand is ACTIVE or UPDATE_APPROVAL_PENDING, which are the backend's rules (otherwise it answers 403).
  - `useAssignPlan` writes the chosen plan into the one commission query, so the cards, outlet pages and Brand Details all update with no refetch or reload.
- **Instant updates:** POC and bank saves now `setQueryData` from the response before a background re-sync, and so does the brand save, through `useSaveBrand` (PATCH returns `brand`).
- **Brand Details** (`BrandDetailsSection` and `BrandEditForm`, above the cards under All Locations):
  - It's read from `GET /api/v1/brands` and edited inline.
  - Only changed fields are sent (`brandForm.changedText`). The address is split and rejoined in onboarding's pipe order.
  - New images are uploaded as `brand_logo`, `brand_primary_image` and `restaurant_fssai`.
  - Saving a live brand asks for confirmation first, because it sends the brand for approval and every outlet shows "Not live" until an admin approves (user decision).
- **Routing:** `isDashboardStatus()` (`utils/jwt.ts`) lets UPDATE_APPROVAL_PENDING use the dashboard. Before, the next token refresh would have sent a partner whose brand edit was pending back to onboarding.
- **Image boxes:**
  - `CroppedImageUpload` gained `required` and `maxFileSizeMb`; it's now `AddRestaurantForm`'s outlet photo box, which can enlarge.
  - `MenuImagesPicker` crops at 3:4 (user decision). Multi-picks crop one after another, clicking a tile replaces it, and an expand icon enlarges it.
  - `AddRestaurantForm`'s delivery menu now uses `MenuImagesPicker` too. The old grid kept previews in the shared outlet store, aligned by index; the form values are now the single source.
  - New `DocumentFileBox` for FSSAI: an image shows a thumbnail that enlarges; a PDF shows a clean file name and View.
  - On the outlet page, all images enlarge in an `ImagePreviewDialog` instead of opening a new tab.
- **Known:** `ImageCropModal` still uses the legacy custom `Modal` (CLAUDE.local.md §2 migration list). The `useOutletStore` preview fields are now unused by `AddRestaurantForm` but kept (`resetForm` still resets them).

### 2026-11-12 — Commission plan slider, fixed plans read-only, bottom padding
- **Picker:** `CommissionPlanDialog` is now a shadcn **Slider** (user request) over the percentage plans, ordered by %, with a clickable % label under each stop.
  - The selected stop shows the plan's full terms in `TierVariables`: commission, order range, base delivery fee and per-km fee, combined-fee cap, payment-gateway fee, per-call fee and GST.
  - **Fixed plans** (USTART's mandatory small-order plans, a flat ₹ per order) are listed read-only beneath, and in short on the section.
  - Logins that can't change the plan get "View details" and the same dialog read-only.
- **Data:** `getCommissionPlans()` returns `{ percentage, fixed }` (`ActivePlan` with the full tier, or `tier: null` for a retired plan). `useAssignPlan` swaps only `percentage` in the cache.
- **`components/ui/slider.tsx`:** the shadcn new-york source on the already-installed `radix-ui` package, the same way `select.tsx` was set up, with `cn` from `@/lib/utils`. `npx shadcn add slider` would produce the same file.
- **Bottom padding:** the Outlet Info pages (`PAGE_CLASS`) and the add/edit form shell now have `pb-24`/`pb-28` repeated per breakpoint, because `md:p-6`/`lg:p-10` would otherwise override a bare `pb-*`.
  - The root cause is `DashboardLayout`: the main area is full height under the header inside an `overflow-hidden` shell, so the bottom of a page can sit below the visible area.
  - I left the layout alone because changing it affects every page, and noted it here.

### 2026-11-12 — Layout bottom cut-off fixed; all fixed plans shown
- **`DashboardLayout`:** from `sm` up, the shell is capped at the screen height (`sm:max-h-screen overflow-hidden`), but the content column could grow with its content. The bottom of every dashboard page, by about the header's height, was clipped and couldn't be scrolled to.
  - Fix: the column is `sm:h-screen`, and `<main>` has `min-h-0`, so it shrinks and scrolls inside the column.
  - This affects every dashboard page: pages that looked "stuck to the bottom" now show their own bottom padding.
  - Outlet Info's extra padding was reduced to `pb-16` / `lg:pb-20`.
- **Fixed plans:** `getCommissionPlans().fixed` is now every FIXED plan from `/tiers`, not just the brand's assignments, since they apply to all brands.
  - In the dialog they sit above the slider.
  - On the commission card they're a read-only table: plan, order value, flat ₹ per order.

### 2026-11-12 — Flat plans as commission-only lines; no decimals
- New `FixedPlanLines`: one line per fixed-plan order band, commission only ("≤ ₹149 · Commission ₹9", "₹150 – ≤ ₹249 · Commission ₹X", "₹250 & above · …"). It replaces the table on the commission card and the full term grids for fixed plans in the dialog, where it sits above the percentage slider.
- `wholeRupees()` (`outletInfoFormat.ts`) shows whole rupees with no decimals. A band's lower bound rounds up (149.01 → ₹150) and its upper bound rounds down, so neighbouring bands read cleanly. `TierVariables` (the percentage plan's terms) uses it too.
- Percentages come from JSON numbers (6.00 arrives as 6), so they show without decimals unless a plan really has a fractional rate.

### 2026-11-12 — Sidebar shows the company name; space under outlet cards
- `DashboardSidebar` shows the brand's `companyName` next to the logo, falling back to `brandName`, then the old restaurant/user name. It reads the cached `useBrandDetail` query (only when the token has a `brandId`), so a Brand Details edit shows there at once.
- Outlet Info: the outlet cards and "Load more" sit in a section with `pb-12`.

### 2026-11-12 — Plan read-only on outlet pages; location choice in sessionStorage
- **Commission:** plans belong to the brand (backend: one active PERCENTAGE assignment per brand, and `/tiers/assign` is brand-level only). The outlet page's `CommissionSection` is `editable={false}`, so it offers View details only, with a note to change the plan in Brand Details (All Locations).
- **`useRestaurantStore`** (header location choice, address list) now persists to **sessionStorage** (`createJSONStorage`), the same key as before.
  - Before, it went to localStorage by default.
  - The old localStorage copy is removed when the module loads.
  - The axios forced-logout path now clears the sessionStorage key.
  - I couldn't find anything that cleared the choice on refresh before this change: localStorage already survived it, and the "All Locations" auto-select only runs when nothing is selected. If a reset still happens, reproduce it with exact steps.

### 2026-11-12 — Pause label; an entry ended early keeps its planned end
- The holidays list labels a header pause "Deactivated unexpectedly" (was "Paused from the header").
- A holiday or pause ended early stays **one** History row: "start – planned end · ended early at X".
  - The backend's V19 `restro_closures.planned_ends_at` keeps the planned end, because ending early overwrites `ends_at` with now. The closures API returns `plannedEndsAt` and `endedEarlyAt`.
  - Entries ended early before V19 have no planned end saved, so they show the range up to the early end.

### 2026-11-12 — Reason tooltip on a disabled outlet switch
- `OutletToggle` wraps a disabled switch in a shadcn **Tooltip** (`components/ui/tooltip.tsx`: the CLI source on the installed `radix-ui` package, `cn` from `@/lib/utils`).
  - The trigger is a focusable `<span>`, because a disabled `<button>` gets no pointer events.
- Reasons:
  - closed by today's hours, with when it opens;
  - no hours set;
  - not live: `notLiveReason` from `/outlet-status` (`OUTLET_REVIEW` / `BRAND_REVIEW` / `ON_HOLD`).
- Because the switch is the shared `OutletToggle`, this applies in the header, on the home card and in the Outlet Schedule sidebar. It replaces the old native `title`.

### 2026-11-12 — Address selector "Add Location" opens the add-outlet page
- Both "Add Location" buttons in `AddressSelector` (the empty-state one and the one in the dropdown) had no action. They now close the dropdown and go to `/dashboard/info/new`.
- They're hidden for outlet-level logins (token with `restroId`), which can't add outlets.

### 2026-11-12 — Add/Edit outlet page: one scroll area
- On `/dashboard/info/new` and `/edit`, the dashboard's `<main>` scrolled the whole page behind the form, and the form's grey background ended after about one screen.
- Cause: `AddRestaurantForm` scrolls inside itself (an `overflow-y-auto` child), which needs a bounded height. The shell had `min-h-[calc(100vh-64px)]`, and the form root, a flex child, grew to its content.
- Fix:
  - `OutletFormPage` is `flex-1 min-h-0` with no min-height, so it fills exactly the space under the header.
  - The form root got `min-h-0`, so only the form scrolls.
  - On phones `<main>` isn't height-capped, so the form grows and the page scrolls as usual.
  - Onboarding's `CompleteSetup` panel is unaffected: it was already bounded.

### 2026-11-12 — Add/Edit outlet page, second fix (supersedes the entry above)
- Bounding the shell to make the form's inner scroll box work didn't hold: the form was clipped (its scroll box got no definite height), and the page still didn't fill the screen on load.
- `AddRestaurantForm` now has a `scrollable` prop:
  - **true** (default, onboarding's fixed panel): unchanged.
  - **false** (dashboard add/edit): no height or overflow of its own, so it grows with its content.
- `OutletFormPage` is `flex-[1_0_auto]`: at least the full height `<main>` gives it, never shrinking below its content. `<main>` does the scrolling, so the background always covers the whole form.
- The earlier `min-h-0` on the form root was removed, so onboarding has its original classes.
- **Lesson:** don't nest a scroll container inside the dashboard's `<main>`; let `<main>` scroll and size the page with `flex: 1 0 auto`.

### 2026-11-13 — Page widths match Orders; headings moved to the dashboard header
- **Width:** Growth (Create Offers, Customer Delighters, Flat Deals, Deal of the Day, Elite Exclusive, Percentage, Quick Setup, and the BOGO / item-discount shell `OfferMenuPageShell`), My Offers, Outlet Schedule and Outlet Info now use Orders' layout: `w-full max-w-[1600px]` with `p-4 md:p-6`, so content lines up with the header. They used to be centred columns, `max-w-3xl`…`max-w-7xl` with `lg:p-10`.
  - Quick Setup's sticky bar no longer bleeds to the old `lg` padding.
  - Create Offers and Customer Delighters headings are left-aligned and the pages top-aligned (they used to be vertically centred).
- **Headers:** `DashboardHeader` has titles for `/dashboard/offers` ("My Offers") and `/dashboard/growth` ("Grow with Offers"); both used to fall back to "Overview".
  - My Offers dropped its in-page title and subtitle. Create Offer now sits in one row with the Active / History tabs.
  - Outlet Info dropped its heading and subheading above Brand Details.
  - `dashboard.offers.myOffers.title/subtitle` and `dashboard.outletInfo.title/subtitle` are now unused but kept.

### 2026-11-13 — Managers & POCs with labels, brand people and bank accounts, OTP verification of contacts
- **People:**
  - `PeopleSection` (replaces `PocSection`) shows managers and POCs. On an outlet page: only that outlet's own (user request), from `GET /restaurants/{id}/people`. Under All Locations, with scope brand: the brand's, from `GET /brands/people`.
  - `PersonRoleLabel` is a chip (Outlet / Brand Manager, Outlet / Brand POC) with an ⓘ shadcn Tooltip:
    - managers can log in to the dashboard, for the outlet or for every outlet;
    - POCs are called for outages and can't log in.
  - Add opens `PersonFormDialog` with **Manager / POC** tabs (user request). Only brand-level logins see the Manager tab and can edit managers.
- **OTP:**
  - `VerifyContactField` sends a code to the person (`POST /contact-verification/send`). The partner types what the person reads out (`/verify`).
  - Forms track the verified values (`"M:…"`/`"E:…"`) and keep Save disabled until the mobile is verified, and the email when given (always for managers). An unchanged existing contact needs no code.
  - It's also in the add-outlet manager modal (`ManagerDetails`), where email is now required for a new manager.
- **Brand bank:** `BankSection` / `BankFormDialog` take `scope`.
  - For the brand, every listed account is the brand's, and `canEdit` is limited to brand-level logins.
  - A PRIMARY change confirms that the whole brand goes for approval.
  - Hooks gained `enabled` so both scopes' hooks can be called and one used.
- **Removed** (orphaned by the above): `PocSection.tsx`, `useOutletPocs`, `useSavePoc`.
- **Lesson:** use `useWatch` rather than `watch()` in new react-hook-form code. `watch()` triggers the React-compiler lint warning `react-hooks/incompatible-library`.

### 2026-11-13 — Make primary, manager access switch, full-width verification, OTP provider
- **Bank:** the own SECONDARY account has **Make primary** (outlet and brand), which is confirmed first.
  - Backend `POST …/bank-accounts/{id}/make-primary` swaps the two rows' details. It can't swap their types, because (owner, account_type) is unique; and the brand PRIMARY row's id is what "same as brand" outlets are mapped to.
  - An outlet that used the brand's account gets its secondary promoted, and the brand mapping is removed.
  - It counts as a primary change, so it goes through approval.
- **Managers:** each card has an access switch (brand-level logins only). Turning it off is confirmed. It's disabled, with a tooltip, for yourself and for the last active manager. The backend now keeps one active manager per outlet too, not just per brand.
  - `ManagerRequest.email` is optional on edit (a blank value keeps the current one), so the switch works for older managers who have no email.
- **Verification rows** moved out of the half-width grid columns, which they overflowed, into full-width rows under the inputs, one block each. Their messages now name the number or email.
- **Provider:** contact-verification mobile codes use the provider chosen in settings (`OtpDispatch.dispatchOtp(target, code)`), the same as login, rather than always SMS.

### 2026-11-13 — Growth pages back to their centred layout
- At the user's request, Growth with USTART and every create-offer page under it are back to how they were: Create Offers, Customer Delighters, Flat Deals, Deal of the Day, Elite Exclusive, Percentage, Quick Setup, and `OfferMenuPageShell` for BOGO / item discount. That means centred `max-w-*` columns, `lg:p-10`, centred headings on the two landing pages, and Quick Setup's sticky bar bleed.
- All eight files are identical to their last committed version. My Offers, Outlet Schedule and Outlet Info keep the full width.

### 2026-11-13 — Verification link back under each field
- After user feedback, the "Send code to this number / email" link and "Verified" sit directly under each field's input again, with the original wording (no value in the text).
- Only the code-entry box needs room: `VerifyContactField` reports `onCodeOpen(true)`, and the Manager / POC form widens that field to `sm:col-span-2`. The box never overflows a half column, and two open boxes stack.

### 2026-11-13 — Code box below the fields; inputs never move
- `useVerifyContact` (`components/OutletInfo/useVerifyContact.tsx`) returns `{ inline, box }`:
  - `inline` is the "Send code" link, "Verified", or "Enter the code below", shown under the field's input;
  - `box` is the code entry.
- The Manager / POC forms render each field's `inline` in place and both boxes stacked in one full-width block under the fields. The inputs keep their exact positions; the previous `col-span` widening is gone.
- `VerifyContactField` is now a thin wrapper rendering both pieces together, for the single-column add-outlet manager pop-up.
- The hook has its own file because react-refresh wants component files to export components only.

### 2026-11-14 — CompleteSetup: schedule banner hidden for a single restaurant
- The "Operational Hours Verification" banner now renders only when "I have More than 1 restaurant" is selected. A single restaurant's hours come from onboarding (saved to restro_schedule at onboard-complete), so the banner was redundant. The submit-time schedule check stays as a fallback: a single outlet with no saved hours still gets BulkScheduleModal.

### 2026-11-14 — Add-restaurant form: serving options as Delivery / Dine-In / Both tabs
- `AddRestaurantForm` used two independent toggle buttons (both could be switched off). It now uses the same shadcn Tabs as the onboarding step (`RestaurantInfo`): Delivery / Dine-In / Both, exactly one selected. "Both" maps to `["DELIVERY","DINE_IN"]`, so the submit and the Dining Timings section are unchanged. Labels reuse `onboarding.restaurant.about.serving*` (en + hi already present).

### 2026-11-14 — Complete Setup spans the header's width
- `OnboardingLayout` wraps every step in `max-w-4xl mx-auto`. On `/grow-with-ustart/complete` it now uses `w-full self-start`, so the restaurant list and the Add Restaurant form line up with the header. Other steps keep the centred 4xl column. (This reverses part of the 2026-08-12 width unification, for this one route only.)
- `AddRestaurantForm` keeps its own tint (`bg-[#f6f8f7]`) and side padding only when `scrollable={false}` (dashboard). In onboarding the layout's `p-8` is the only inset, so the form no longer looks like a box inside the page.

### 2026-11-14 — Complete Setup's add form: no opening-hours box
- New `AddRestaurantForm` prop `showTimingsSection` (default true). `CompleteSetup` passes false, so the "Opening hours - same as brand" box is hidden and `timingsSameAsBrand` is always sent as false. The new outlet starts without hours, and the Verify Schedules banner / submit gate on Complete Setup makes the owner set them before the menu step. The dashboard Add Outlet page keeps the box, since it has no verify step.

### 2026-11-14 — Complete Setup: multi-branch brand switching to a single restaurant
- A brand onboarded as multi-branch has no outlet. If the owner picks "single" on Complete Setup, the Add Restaurant form creates that outlet.
- Its hours were already given at onboarding (saved on the brand), so the form doesn't ask again. `AddRestaurantForm` has `useOnboardingHours` (Complete Setup passes `!isMultipleRestro`): it shows an info note (`setupForm.onboardingHoursNote`) and sends `timingsSameAsBrand: true`. The backend copies the brand's operating hours, plus dining hours for dine-in.
- A first version that put hour editors on the form (`collectHours` + `operatingHours`/`diningHours` on `POST /restaurants`) was reverted the same day at the user's request.

### 2026-11-14 — Verify Schedules: "Same as brand" per restaurant
- `BulkScheduleModal` reads the brand (`useBrandDetail`, `GET /brands`, which now returns the onboarding `operatingHours`). When the brand has a full week, each editable restaurant gets a "Same as brand" checkbox.
- Ticking copies those timings into that restaurant's schedule, marks it verified and hides the editor. Unticking shows the editor with the copied timings to adjust. Saving goes through the existing create/PATCH schedule calls, so nothing new on save.
- Covers the multi-restaurant case. A single restaurant created in Complete Setup already takes the onboarding timings (`useOnboardingHours`).

### 2026-11-16 — Orders: live backend streams replace the mock order data
- **Streams.** Contract: `ustart-backend/docs/integration-docs/restro-orders.md`.
  - `DashboardLayout` opens the counts stream (`useOrderCountsStream`, `GET /api/v1/restro/orders/counts/stream`) on every dashboard page. It feeds the sidebar's Orders badge (`usePendingOrders` = server `newOrders`).
  - The Orders page opens the full order stream (`useLiveOrders`, `GET /api/v1/restro/orders/stream`).
  - Both follow the header's `AddressSelector`: an outlet = `?restroId=`, "All Locations" = no filter. Changing it reopens both streams.
- **SSE client.** `src/api/sse.ts` is a fetch-based client. `EventSource` can't send the Bearer header, and this avoids a dependency.
  - On 401/403 it refreshes the token once, then stops if refused again.
  - When the server closes a stream (token expiry) it reconnects at once; on errors it backs off from 1 s up to 30 s.
  - `BASE_URL` is now exported from `api/axios.ts`.
- **Mapping.** `api/orderMapper.ts` maps the backend `RestroOrderDTO` to the existing card `Order` type.
  - Numeric status tracks become the card status strings; timeline logs map the same way.
  - Timestamps are parsed as IST.
  - `Order` gained `acceptBy`; `deliveryPartner.distanceFromRestro` is optional because the backend doesn't send it.
- **API and store.**
  - `api/ordersApi.ts` calls the real endpoints and was removed from `mockDashboardService`.
  - `useOrderStore` was rewritten: live `orders` map, `counts`, an on-demand `completed` list, and stream state.
  - The store is **not persisted** any more: orders carry customers' phones and addresses. An old `order-storage` localStorage copy is removed once.
  - `ORDER_STATUS_GROUPS.Completed` now includes rejected and cancelled statuses.
  - `useOrderService` (mock 30 s polling) was deleted.
- **Cards.**
  - `ActiveOrderCard` counts down to the server's `acceptBy`. The client-side auto-reject at 0 was **removed**: it would have recorded a restaurant rejection, and the server cancels the order as "not responded" itself. Accept is disabled after the deadline.
  - The gift-message input was removed, since the accept API takes no message.
  - `ProcessingOrderCard` uses the shared Completed group, and shows the partner distance only when known.
- **Other changes.**
  - The Ready tab's mock "complete" action is gone: pickup comes from the delivery partner.
  - `RecentOrders` pages `GET /api/v1/restro/orders?tab=ALL` (backend tab added the same day).
  - Action errors show the server's message in a toast.
  - `OrdersTabs` shows "Reconnecting…" while the order stream is down.
  - New i18n keys (en + hi): `dashboard.orders.actions.reconnecting`, `dashboard.orders.card.acceptWindowClosed`, `dashboard.orders.actionFailed`, `dashboard.orders.loadFailed`.

### 2026-11-16 — Orders: connection states, reconnect banner, card data guards
- **Connection states.** `api/sse.ts` reports `connecting | live | reconnecting | stopped`, kept in the store as `streamStatus`.
  - `OrdersTabs` shows the matching label: live / connecting / reconnecting / off.
  - The new `OrderStreamBanner` (built from `Button`; there's no shadcn Alert yet) appears while reconnecting or stopped. Its "Reconnect now / Reconnect" button calls `useLiveOrders().reconnect()`, which reopens the stream.
- **Completed tab** comes from the API (`GET ?tab=COMPLETED`). It reloads when the tab opens and whenever the stream reports an order finishing.
  - The backend stops sending a restaurant updates after pickup. `orderMapper` also shows DELIVERED and UNDELIVERABLE as picked up.
- **Card guards.**
  - Phone, address, distance, coupon and discount render only when present: `!!discountAmount`, so a 0 never prints.
  - The customer phone button and the partner "Call" are `tel:` links. The partner "Track" button is hidden until there's a tracking link.
  - New `OrderItemExtras` shows each line's options/add-ons and note on the cards and in the items modal.
- **Timers and extensions.**
  - The prep timer and the delay modal count to the server's `estimatedReadyAt`, so extensions apply exactly.
  - Delay-modal extension options are capped at the backend's 30 min per extension.
- **New i18n keys (en + hi):**
  - `dashboard.orders.actions.connecting` and `.liveOff`;
  - `dashboard.orders.card.itemNote`;
  - `dashboard.orders.stream.*`.

### 2026-11-30 — Browser notifications, phase 1: permission prompt and bell popover
- **What:** the dashboard now asks restaurants to turn on browser notifications.
  - `NotificationPermissionBanner` (in `DashboardLayout`, above every page) shows while the browser hasn't been asked yet, for accounts with a brand.
  - "Not now" hides it for the tab's session: `useNotificationStore.promptDismissed`, persisted in **sessionStorage** (user decision), reset on logout.
  - The header bell is now `NotificationBell`, a shadcn `Popover` (new `components/ui/popover.tsx`, on the installed `radix-ui` package). It replaces the hand-rolled dropdown with its own outside-click handler.
  - The bell shows the status (on / off with an Enable button / blocked with unblock steps) and the still-empty list. Its red dot now means "not turned on yet"; before, it was always shown with nothing behind it.
- **Files:** `lib/browserNotifications.ts` (support check, request, permission watcher, test notification), `features/notifications/{store,hooks,components}`, `components/ui/alert.tsx` (shadcn Alert, for the banner).
- **Gotchas:**
  - The browser only allows the permission request from a click. A blocked site can't ask again, so the bell explains how to unblock.
  - Unsupported (no `Notification`, or not HTTPS / localhost) hides everything.
  - Android Chrome can't create notifications outside a service worker, so the test notification is skipped there, though the permission still gets set.
- **Not yet:** nothing sends real alerts. Phase 2 is the notification stream (new orders, etc.) feeding the bell list and showing notifications while the tab is hidden. Phase 3 is Web Push (FCM + service worker) for alerts with the browser closed.
- **New i18n keys (en + hi):** `dashboard.notifications.*` (the bell's old hard-coded English empty state now goes through `t()` too).

## 2026-12-01 — Browser notifications, phase 2: Firebase web push
- **What:** order alerts now come from the backend through Firebase Cloud Messaging (same Firebase project
  as the customer app): new order, accept window running out (2 min before auto-cancel), order cancelled by
  the customer / USTART. Contract: `ustart-backend/docs/integration-docs/push-notifications.md`.
- **Files:** `src/lib/firebaseMessaging.ts` (the only Firebase code: config from `VITE_FIREBASE_*`, token
  register / unregister, foreground listener), `public/firebase-messaging-sw.js` (background notifications
  + click → `/dashboard/orders`), `src/lib/alertSound.ts` (Web Audio chime, no asset),
  `features/notifications/hooks/usePushNotifications.ts` (mounted in `DashboardLayout`).
- **Behaviour (user decision):** a visible dashboard tab gets a sonner toast + chime, never a system popup;
  hidden tab / background browser → the service worker's system notification. The order list still updates
  from the SSE order stream; pushes only alert.
- **Why the SW gets its config in the URL:** files in `public/` aren't processed by Vite, so they can't read
  `import.meta.env`. The web config is public by design. Keep the CDN compat version in the SW equal to the
  `firebase` npm version.
- **Token lifecycle:** registered (`POST /api/v1/fcm-tokens`, platform WEB) on every dashboard load once
  permission is granted - only for accounts with a brand. Logout calls `unregisterPushToken(token)` before
  the access token is cleared (DELETE needs the bearer). The token is kept in sessionStorage only.
- **Gotcha:** no Firebase env vars = push silently off (by design); check the browser console warning.

## 2026-12-01 — Order History page (/dashboard/history)
- The sidebar already linked "Order History" to `/dashboard/history`, but no route existed. Now
  `features/dashboard/outlets/history/OrderHistory.tsx`, on `GET /api/v1/restro/orders/history`
  (`ordersApi.history`).
- Filters: date range (default last 7 days, max 90, enforced by the backend too), outcome pill tabs
  (All / Completed / Rejected / Cancelled / Not accepted), debounced search (order id, 10-digit mobile,
  customer name). Totals cards cover the whole range + outlet, not the tab or search.
- Uses the header's outlet selection (`useSelectedOutlet`, now exported from `useOrdersData`) and reuses
  `OrderItemsModal` + `toOrder`. Row outcome is derived client-side with the same rules as the backend's
  `RestroOrderOutcome` (`ordersApi.outcomeOf`) - keep the two in step.
- TanStack Query key `ORDER_HISTORY_KEY`; `logout()` removes it (customer names).

## 2026-12-01 — Alerts with the dashboard / Chrome closed: one-click setup
- **Browser limits (can't be coded around):** web push only reaches a running browser. Windows/Linux Chrome
  needs "Continue running background apps when Google Chrome is closed"; macOS Cmd+Q stops pushes; Android
  works closed; iOS only from Add to Home Screen (16.4+). A closed tab can't play our chime (service workers
  have no audio, browsers ignore custom notification sounds) - the SW now sets `silent: false` so the OS
  plays its sound.
- `NotificationPermissionBanner` is now the full setup: step 1 enable (or the blocked message + copy
  `chrome://settings/content/notifications`), step 2 `OsAlertSetup` OS buttons (detected OS pre-selected via
  `lib/clientOs.ts`; Windows/macOS open OS notification settings with `ms-settings:` /
  `x-apple.systempreferences:` links; Chrome pages can't be opened by a site, so they're copied). The bell
  has the same controls. After notifications are on, "Got it" hides the banner per browser (localStorage
  `ustart-alert-setup-done`, deliberately not reset on logout - it's a device setting).
- New shadcn `toggle.tsx` / `toggle-group.tsx` on the installed `radix-ui` package (no install).
- **Bug fixed:** `public/firebase-messaging-sw.js` loaded Firebase compat 11.10.0 while package.json has
  `firebase` 13.4.0; now 13.4.0. Keep the two equal on every upgrade.
- The deep links are untested on real machines - if one fails on some OS version, fall back to the hint text.

## 2026-12-01 — Notification setup simplified (user correction, same day)
- Replaces the entry above's UI. **Home banner** is back to the original: only while permission is 'default',
  one button for the browser's Allow prompt + "Not now". No OS buttons, no chrome:// links (user: not wanted).
- **Bell** (once notifications are allowed): one short line "Get order alerts even when the dashboard is
  closed" + "Show steps" -> `BackgroundAlertsDialog`, which shows only the detected device's steps
  (`lib/clientOs.ts`; general steps when unknown) and, on Windows/macOS, a button that opens the OS
  notification settings.
- The modal also opens by itself while notifications are allowed, until closed once in this session
  (`store/backgroundAlerts.ts`, sessionStorage `ustart-background-alerts-dismissed`). A site can't read OS
  settings, so "not set up" can only mean "not dismissed this session".
- Removed: `OsAlertSetup.tsx`, `components/ui/toggle.tsx` / `toggle-group.tsx` (added earlier the same day,
  now unused), the `setup.*` texts (replaced by `dashboard.notifications.background.*`).
- 2026-12-01 (later): logout now also clears `ustart-background-alerts-dismissed` (`resetBackgroundAlerts`),
  next to the existing `useNotificationStore.reset()` (banner "Not now"), so the next login on the tab
  starts fresh. The push token key is already cleared by `unregisterPushToken`.
- 2026-12-01 (later): the bell shows "Turn on notifications" whenever notifications aren't on, including
  blocked. Blocked can't reopen the browser prompt; the click re-checks (allowed meanwhile = turns on,
  else the existing blocked toast).
- 2026-12-01 (later, user decision): the banner's "Not now" is no longer persisted (`useNotificationStore`
  dropped zustand `persist`; the old `notification-prompt` sessionStorage key is removed on load). While
  permission is 'default' the banner shows on every page load and login, and the bell always has the
  Enable button. Once allowed, nothing changes (bell line + steps modal, once per session).

## 2026-12-03 — Push token re-registered on tab focus
`usePushNotifications` re-registers the FCM token when the tab becomes visible again (at most every 10 min). Why: on 2026-12-02 a dashboard token died while the tab stayed open and nothing replaced it until a reload, so pushes had no device. No UI change.

## 2026-12-03 — Notification list in the bell; notifications open their order (user request)
- **List:** `store/useNotificationInbox.ts` (zustand `persist`, localStorage `ustart-notifications`, newest first,
  max 50). Rows are read/unread; "Mark all as read" and "Clear all"; the bell badge shows the unread count
  (the red "not turned on" dot only when nothing is unread). `components/NotificationList.tsx` renders it with
  the favicon per row; known types use our i18n texts, others the push's own title/body.
- **Two sources:** visible-tab pushes go straight in (`usePushNotifications`). Background pushes are received by
  the service worker, which has no localStorage, so it writes them to IndexedDB `ustart-push-inbox` and posts
  `ustart-push-received` to open tabs; `lib/pushInbox.ts` moves them into the list on load, on that message and
  on tab focus. The DB/store/message names are duplicated in the worker - keep them equal.
- **Click target:** `/dashboard/orders?orderId=…&restroId=…` from the system notification, the toast and the
  list. `hooks/useFocusedOrder.ts` switches a different single outlet to the order's outlet, opens the order's
  tab from its live status (not in the stream after 2 s = finished -> Completed; the stream reports 'live'
  before its snapshot), scrolls to it, rings it for 4 s, then removes the query. Completed only holds the last
  50, so an old order may not be found - nothing breaks, it just isn't highlighted.
- **Firebase console tests** carry a `notification` part: the Firebase SDK shows those itself (no icon, our
  handler can't change it). The worker now only records them; before, it also showed a second, empty
  "USTART" notification for them. Our backend pushes are data-only and show `/icon.png`.
- **Logout** clears the list and the IndexedDB inbox (shared computers: the next account must not see this
  outlet's orders).

## 2026-12-04 — Logged out after ~15 min idle: causes and fix
- **How tokens work:** access token = 15-min JWT, in memory only (`api/axios.ts`); refresh token = httpOnly
  cookie, rotated by every `POST /api/v1/auth/refresh`. `AuthContext` refreshes on a timer, the axios 401
  interceptor and the SSE client refresh on 401; all share one in-tab `refreshPromise`.
- **Causes (backend logs 2026-12-04):** (1) restro sessions had a 15-min idle window and the timer fired 60 s
  before expiry - a sleeping laptop or a frozen background tab missed that minute -> "idle window lapsed";
  (2) two tabs refreshing at the same moment sent the same cookie -> the second counted as theft
  (`REUSE_DETECTED`) and ended the session everywhere; (3) the 8-h absolute cap.
- **Fix:** backend restro policy 72 h idle (2026-12-26, was 12 h), no cap since 2026-12-22 (user decisions; admin 2 h idle / 8 h cap).
  `refreshAccessToken` runs inside a Web Lock (`ustart-auth-refresh`) so tabs refresh one after another;
  the timer fires at half the token's remaining life; a tab coming back into view (or the network coming
  back) refreshes at once when under 2 min remain.
- **Rule:** never call `POST /auth/refresh` outside `refreshAccessToken` - the lock is what keeps several tabs
  from killing each other's session.
- 2026-12-04 (later): `withRefreshLock` is `async` - `navigator.locks.request` with a promise-returning
  callback is typed `Promise<Promise<T>>`, which didn't compile as `Promise<T>`.
- 2026-12-04 (user request): logout clears notifications on every path. `AuthContext.logout` already reset
  the list; the axios forced logout (refresh failed) skipped it - it now removes `ustart-notifications`
  (key in `notifications/store/notificationStorageKey.ts`) and calls `clearInboxPushes`, which also closes
  this site's notifications still on screen.

## 2026-12-04 — New-order card: prep-time stepper, offer behind "Total Bill" (user request)
- `ActiveOrderCard`: the prep-time dropdown (5/10/15/20, nothing preselected) is now a shadcn-Button - / +
  stepper: default 20 min, 5-min steps, 5-60 min (= backend `AcceptOrderRequestDTO` @Min(5) @Max(60)).
  Accept is usable at once since a time is always set. `dashboard.orders.card.selectTime` is now unused.
- The restaurant-funded offer (`discountAmount` / `discountCoupon`) is no longer a "PROMO" row in the item
  list. Hovering, tapping or focusing "Total Bill" (label unchanged) opens the shadcn Tooltip with the offer
  (or "No offer on this order") and the amount. Kept the tooltip's standard dark style: its arrow is drawn in
  `primary` inside `components/ui/tooltip.tsx`, so a white box would show a mismatched arrow.
- Only the New-order card changed; `ProcessingOrderCard` keeps its existing offer display.
- 2026-12-04 (later, user request): New-order card item rows read "● Aloo Tikki Burger x2 ...... ₹400" -
  the quantity badge ("x2", was "2x" before the name) follows the name; the price stays on the far right.
- 2026-12-04 (later, user request): the stepper buttons carry text ("Reduce 5 mins" / "Add 5 mins", en+hi)
  next to the - / + icons. The "Total Bill" tooltip only exists when the order has an offer; without one the
  label is plain (`noOffer` text removed). The label + dashed underline is a small `TotalBillLabel` so both
  cases look identical.
- 2026-12-04 (later, user request): customer delivery addresses on every order card showed the stored
  pipe format ("Badshahpur Sohna Rd|Sector 48||Gurugram|..."). `toOrder` now runs them through the existing
  `formatAddress` (OutletInfo/outletInfoFormat.ts): comma-separated, empty parts dropped. Storage unchanged -
  the backend still parses the pipes (AddressUtils, geocoding).

## 2026-12-04 — Deleted dishes switch off their offers (user decision)
- Backend: deleting a dish / category (or removing a variant in an item-group save) switches off running
  offers that name it and returns them as `deactivatedOffers`; resuming such an offer is refused while
  `needsMenuChange` is true. Cause: an offer naming deleted dish 14 crashed the offers list.
- `store/useDeactivatedOffersStore.ts`: `menuApi.deleteMenuItem` / `deleteCategory` and
  `customizationApi.saveGroupCustomizations` hand `deactivatedOffers` to it (it also invalidates the offers
  query). `components/offers/DeactivatedOffersDialog.tsx` (mounted in DashboardLayout) lists them with a
  "Go to My Offers" button. DELETE /menu/categories now answers 200 with a body (was 204).
- My Offers: a paused offer with `needsMenuChange` shows an amber note and "Change dishes" instead of Resume;
  it selects the offer's outlet and opens the BOGO page (the only offers that name dishes). The BOGO page no
  longer ticks deleted dishes, so saving it drops them; then Resume works.

## 2026-12-05 — Dashboard stat cards use real data (user request)
- The home page's 4 stat cards were made-up numbers (`dashboardApi.getStats` + `MOCK_STATS`). Now
  `useStats` (hooks/useDashboardData.ts) is a TanStack query on `ordersApi.stats` → backend
  `GET /api/v1/restro/orders/stats?restroId=`, refetched every 60 s, key `DASHBOARD_STATS_KEY` (removed on logout).
- Definitions (backend): today (IST) **completed** orders only; revenue = their restaurant order value (same as
  Order History's "completed value", not payout); average = revenue / orders. Rating: one outlet = its own;
  All Locations = mean of each rated outlet's average, every outlet weighs the same (user decision 2026-12-05;
  unrated outlets left out); the count shown is total ratings.
- Nothing records ratings yet (order-rating flow not built), so the rating card shows "—" / "No ratings yet".
- Removed with it: `api/dashboardApi.ts`, `MOCK_STATS`, `StatMetric`, and the restaurant store's `stats` /
  `loading` / `setStats` / `setLoading` (only the mock used them). `mockDashboardService` now only wraps the
  real `restaurantApi` (name is historical).
- Still static on the home page (not data, flagged to user): BoostWidget button has no action; HelpWidget links are `#`.
- 2026-12-05 (user request): home page BoostWidget is now "Improve your orders" (offers, "up to 20%" sales
  wording given by the user) and its button "Create Offers" opens /dashboard/growth (it had no action before).

## 2026-12-05 — Outlet manager login (user request)
- An outlet manager = restro token with `restroId` (added by a brand user in Outlet Info → People, outlet scope).
  User decision: same screens, no extra notes - only buttons hidden; the backend refuses the same actions (403).
- Can: orders, order history, dashboard stats, outlet status / holidays / hours, offers for their outlet,
  menu Stock tab (availability only - price stays brand-only, user decision). Outlet Info is view only.
- Frontend gating (`!user?.restroId`): AddressSelector pins the header to their outlet and hides "All Locations";
  MenuEditor redirects every tab except /stock to stock, MenuTabs shows only Stock and no submit/review,
  MenuItemList hides Add item, CategorySidebar hides category add/edit/delete, MenuItemCard food-type toggle off,
  MenuScore hides the Menu Editor card; OutletDetailView hides Edit, EditOutletPage redirects, PeopleSection
  hides Add, BankSection gets canEdit=false (edit / add / make-primary hidden).
- Backend side: ustart-backend docs/integration-docs/authentication.md "Outlet manager" table.

### 2026-12-05 — Category names unique per parent; category save errors now surface
- Backend (V32): top-level category names unique per brand, subcategory names unique per parent;
  the same name under different parents is allowed; case/space-insensitive; deleted ones don't count.
  A clash returns 409 with a readable `message`.
- Found while wiring that: `useMenuStore.addCategory/updateCategory` swallowed errors, so
  `AddCategoryModal` closed as if the save had worked. Both now rethrow; the modal shows the server's
  message under the name field (fallback `dashboard.menuEditor.submitFailed`) and stays open.

### 2026-12-05 — Add-item page hides the menu tab bar
- `MenuEditor` no longer renders `MenuTabs` (Menu Editor / Inventory / … tabs and Submit Changes) on
  `/menu/new` (user request); the add-item page keeps its own actions.

## 2026-12-12 — Outlet POS store id (e.g. Petpooja Restaurant ID) (user request)
- Backend (V34): each outlet can store its id at the brand's POS. `GET /api/v1/pos-providers` entries
  now carry `requiresOutletRef` + `outletRefLabel`; `GET /api/v1/brands` and the outlet detail carry the
  brand's `posProviderId`; the outlet detail and onboarding read-back carry `posStoreRef`.
- One field everywhere: `features/onboarding/components/common/PosStoreRefField.tsx` (shadcn `Label` +
  `Input` + `RequiredMark` + error; label = provider's `outletRefLabel`; no hint text, user request).
  Helpers in `features/onboarding/utils/posStoreRef.ts`. Never checks a provider by name.
- Where it shows: onboarding `RestaurantInfo` (single-outlet only, inside the POS card, from the selected
  provider), `AddRestaurantForm` (create: brand's provider via `useBrandDetail`; edit: outlet detail's
  `posProviderId`), `EditRestaurantModal` (outside the setup lock - the backend allows it in setup), and
  read-only in `OutletDetailView` when set.
- Zod: both schemas got `posStoreRef` + a UI-only `posStoreRefRequired` flag the form sets from provider
  data (a static schema can't see fetched data); messages are i18n keys rendered with the label.
  Required on create; on edit only once an id is saved (or, in onboarding, the provider changed) -
  outlets from before store ids existed aren't blocked. Edits send the id only when changed.
- A 409 "already linked" is put on the field (`isPosStoreRefConflict`: 409 whose message names the
  label - 409 is also used for bank/manager clashes). Onboarding has no field-level mapping: its submit
  is on the documents step, so the backend message shows as the usual toast there.
- The provider label is backend data, so it stays English in the Hindi UI.

## 2026-12-12 — Change POS from Brand Details (user request)
- Backend: `GET`/`PUT /api/v1/brands/pos` (brand-level only; contract ustart-backend
  `docs/integration-docs/brand-pos.md`) saves the brand's provider and EVERY outlet's id in one request.
  `GET /api/v1/brands` now also returns `usesPos` / `posProvider`.
- UI: `BrandDetailsSection` shows a "POS" field; brand-level logins get "Change POS", which opens
  `components/OutletInfo/BrandPosDialog.tsx` (shadcn Dialog; Yes/No as the Tabs segmented control used
  elsewhere; provider via `features/onboarding/components/common/PosProviderSelect.tsx`; one
  `PosStoreRefField` per outlet, labelled with `outletRefLabel`, when the provider `requiresOutletRef`).
  Outlet-level users only see the value. User rule: fields, labels, required marks and errors only - no
  hints/notes/confirmation text. Hooks `useBrandPos` / `useSaveBrandPos` (under `OUTLET_INFO_KEY`, so
  logout clears them; a save refreshes all Outlet Info queries and statuses).
- `PosProviderSelect` = onboarding's CreatableSelect moved out of `RestaurantInfo.tsx` unchanged (plus
  `dark:` classes). Inside a Radix Dialog don't pass `menuPortalTarget`: the dialog blocks pointer events
  outside its content, so a body-portalled menu can't be clicked.
- Ids: the backend keeps an outlet's id when the brand switches away from a provider that needs ids, but
  never returns it (`posStoreRef` only for the current id-requiring provider), so the dialog prefills only
  what it gets. Per-outlet 400/409 come back as `{ code, restroId }` and are put on that outlet's field.
- A partner's change sends a live brand (all outlets offline) and each changed live outlet for approval;
  the existing pending notice covers it.
- `AddRestaurantForm`: the per-outlet POS question is hidden when creating an outlet - the backend now
  copies the brand's POS onto new outlets. Still shown when editing (open question: ustart-backend
  ARCHITECTURE_REVIEW M55).

## 2026-12-12 — POS-managed menus are view-only; POS brands activate without the menu step (user request)

Backend: ustart-backend ARCHITECTURE_REVIEW M56 (Petpooja Phase 1). "POS-managed" = the brand's listed POS
provider has `requiresOutletRef` (data, never the provider's name); the backend syncs each outlet's menu from
the POS and refuses every partner menu write with 403 `MENU_MANAGED_BY_POS`.
- `api/posMenuApi.ts` + `hooks/usePosMenu.ts`: `GET /api/v1/restro/pos/menu/status?restroId=` (no restroId =
  brand level: only `menuManagedBy`), `POST /api/v1/restro/pos/menu/refresh?restroId=` (429 within 5 min). One
  TanStack query per outlet (`POS_MENU_KEY`, cleared on logout in `AuthContext`); polls every 5 s only while
  `menuSyncStatus === 'SYNCING'`. `POS_MENU_KEY` lives in the api file so `AuthContext` can import it without a
  cycle (the hook imports `useAuth`).
- `useMenuCanEdit()` is now the single edit gate of the menu editor: `!user.restroId && !posManaged`.
  `CategorySidebar`, `VariantRow`, `MenuItemList` use it instead of their own `!user?.restroId`;
  `MenuItemCard` hides edit / block / delete and the food-type cycle when POS-managed.
- `MenuTabs`: POS-managed = one tab (the menu) and `PosMenuSyncLine` (provider · last sync · Refresh) in place of
  review / submit. `MenuEditor` redirects every other tab to `edit`, and shows "Select an outlet…" for a brand user
  on All Locations (a POS menu exists only per outlet). The sidebar's "Go to add-ons" is hidden.
- Categories now load for the header's outlet (`fetchCategories(restroId)`); POS-managed brands reload the
  category tree on an outlet switch (each outlet has its own categories). Other brands get the same list as before.
- Onboarding `CompleteSetup`: for a POS-managed brand the final button is "Activate Brand" - it calls
  `POST /api/v1/brands/activate` directly (no upload-menu step); the backend queues each outlet's first fetch.
- Outlet pause (header toggle) is unchanged and still allowed. New i18n keys: `dashboard.menuEditor.pos.*`,
  `onboarding.restaurant.complete.activateBrand` (en + hi).
- Not built: a `MENU_MANAGED_BY_POS` interceptor (the backend message is shown by `getErrorMessage`; the UI
  normally never offers the write), and hiding the Add-on Library route itself for POS brands (its writes 403).

## 2026-12-12 — Orders of POS outlets: "Sent to POS" / "POS failed" on the order card (backend M57)

Backend Phase 2: an order placed at an outlet with a live POS link (Petpooja) still reaches this dashboard
exactly as before, and is also sent to the POS by a background worker. Decision (recorded in the backend's
`docs/internal/pos-integration.md` "Orders"): **the dashboard stays fully usable for POS outlets** — accept /
reject / ready / cancel all still work. Both channels drive the same order: a status the restaurant sets on the
POS (accepted, food ready, cancelled) moves the card here through the normal order stream, and a reject/cancel
here is sent to the POS as a cancel. Whichever acts first wins; the other is a no-op.
- `RestroOrderDto.posPush` (`'SENT' | 'FAILED' | 'PENDING' | null`) -> `Order.posPush` (`orderMapper.ts`,
  `types/dashboardTypes.ts`). null = not a POS order.
- `components/orders/PosPushBadge.tsx`: only SENT ("SENT TO POS", emerald) and FAILED ("POS FAILED", red) are
  shown, next to the order id on `ActiveOrderCard` and `ProcessingOrderCard`; PENDING and null show nothing (no
  extra text or tips, per the request). The badge updates live: the backend pushes the order on the stream when
  the send finishes.
- `components/ui/badge.tsx`: first shadcn Badge in this repo (new-york source of `npx shadcn add badge`, written
  by hand because no commands could be run in that session — re-running the add command should be a no-op diff).
- i18n: `dashboard.orders.card.posSent` / `posFailed` (en + hi). Dark variants on both colours.
- Not built: a retry button for partners (retry is admin-only, in the ops dashboard), and any "pending" state.

### 2026-12-12 — POS review fix: Add-on Library closed for POS-managed menus

- `outlets/menu/AddonLibrary.tsx` and `AddonFormPage.tsx` now redirect to the menu editor (`useAddonLibraryPaths().menu`)
  when `usePosMenu().posManaged` - the sidebar link was already hidden, but the routes (`/dashboard/menu/addons`,
  `/addons/new`, and the onboarding copies) were still reachable by URL and showed create/edit controls the backend
  refuses with 403 `MENU_MANAGED_BY_POS`. The backend's brand add-on list is now empty for POS brands anyway
  (owner rule, backend docs/integration-docs/menu-addons.md). No new texts.
- The redirect sits after every hook call (rules of hooks); while the POS status is still loading the page renders
  normally for a moment, then redirects.

## 2026-12-13 — POS: first-sync loader, POS fields read-only on outlet screens (user decisions D1, D3)

Backend: ustart-backend ARCHITECTURE_REVIEW M56 (D1) and M55 (D3, resolved).
- **D1 - no empty POS menu.** `usePosMenu` now also returns `awaitingFirstSync` (POS-managed, outlet chosen, no
  `lastMenuSyncAt`, status not failed) and `firstSyncFailed` (same, status FAILED / QUARANTINED / NOT_CONFIGURED /
  DISABLED). It polls every 5 s while `SYNCING`, and also while a never-synced outlet is still `NEW`. `MenuEditor`
  shows the tab bar + the existing menu loader (`dashboard.menuEditor.loadingMenu`) while awaiting, and only the tab
  bar on failure (its sync line already shows "Sync failed" + Refresh). Categories/items reload whenever
  `lastMenuSyncAt` changes, so the first menu (and every later sync) appears without a page reload. No new texts.
  Backend side: customers don't see such an outlet (nearby) and get 409 `MENU_SYNCING` on its menu/checkout.
- **D3 - POS is brand-level.** New `onboarding/components/common/OutletPosReadOnly.tsx` (disabled shadcn Switch +
  read-only Input, same `posQuestion` label) replaces the editable POS question in `AddRestaurantForm` (edit mode)
  and `EditRestaurantModal`. Neither sends `usesPos`/`posProvider` any more (the backend ignores them on outlet
  create/edit); the outlet's POS id (`PosStoreRefField`) stays editable with its old rules. `outletSchema`'s
  "Select a POS provider" refine was removed (the field can't be edited there). The brand's POS changes only via
  Brand Details → Change POS (`BrandPosDialog`); onboarding's brand-level `RestaurantInfo` question is unchanged.
  Outlet Info's detail view already showed it read-only. This closes the open question noted in the 2026-12-12
  "Change POS" entry above.

## 2026-12-18 — POS onboarding: merchant ID replaces the restID, UStart activates POS brands, Sync dialog, review fixes

Why: Petpooja issues its restID only after UStart contacts it, and a partner-typed restID routes real orders and
inbound POS events, so a wrong or squatted value misroutes money-bearing orders (review RW-1 Critical, RW-2
security). User decisions 1-4, 8, 9 (plan "CURRENT TASK (2026-12-18)"); backend contract: ustart-backend
docs/integration-docs onboarding.md, restaurant-create/update/detail.md, brand-activation.md "POS brands",
brand-pos.md, pos-menu.md.
- **Merchant ID, never the restID (RW-1/RW-2).** `utils/posStoreRef.ts` → `utils/posMerchantId.ts`,
  `common/PosStoreRefField.tsx` → `common/PosMerchantIdField.tsx` (renamed). Every partner form (onboarding
  RestaurantInfo, AddRestaurantForm, EditRestaurantModal) asks for `posMerchantId`, labelled with the provider's
  new `merchantIdLabel`; `posStoreRef` is never sent (backend 400 POS_STORE_REF_NOT_ALLOWED) or shown. Onboarding:
  required whenever shown (backend requires it). Outlet edit: required once saved. Read-only once UStart has set the
  outlet up - known for an ACTIVE POS outlet (`posOnboarding`), otherwise learnt from a 409
  `POS_MERCHANT_ID_LOCKED`, which puts a translated "Contact UStart" error on the field and resets it to the saved
  value. The detail page shows it (`OutletInfo/PosMerchantIdRow.tsx`); outlet-level logins (no edit page) get a
  pencil + shadcn Dialog using `PUT /restaurants/{id}/pos-merchant-id`. The 409 "already linked" handling is gone
  (merchant IDs aren't unique).
- **UStart activates POS brands (decisions 3-4, RW-8).** `POST /brands/activate` now activates nothing for a POS
  brand. CompleteSetup's "Activate Brand" shows `common/PosActivationDialog.tsx` (contact UStart, reply to the
  approval email, allow up to 3 working days, then "we'll activate it") on WAITING_FOR_ACTIVATION and stays put; the
  dashboard stays locked by the token's brand status. `useBrandPosOnboarding` (GET /brands, same OUTLET_INFO_KEY
  entry) re-reads every 60 s while waiting (visible tab only); on ACTIVE it refreshes the session and opens the
  dashboard. The final button waits for the POS status (retry on error), and UploadMenu sends POS brands (and a
  failed status) back to Complete Setup - the old paths to the dashboard / menu step are gone.
- **Sync dialog (decision 8, RW-3/RW-12).** PosMenuSyncLine's Refresh → "Sync", opening
  `MenuEditor/PosMenuSyncDialog.tsx`: one line (press the menu sync button in your POS portal), last sync, and
  "Reload status" = refetch of GET status. `refreshPosMenu` / `useRefreshPosMenu` removed (the POST is deprecated).
  `lastMenuSyncAt` is IST-naive: parsed with `parseIst` (orderMapper) and shown with `timeZone: Asia/Kolkata`.
- **Sync states (RW-4/RW-5/RW-6).** `posSyncState()` maps the status once (syncing / failed / synced / notSynced;
  null and unknown = not synced). MenuEditor's never-synced body: loader only while SYNCING, "Sync failed" for every
  failed status, "Not synced yet" otherwise - no more endless loader before UStart maps the outlet. Polling: 5 s
  while SYNCING, 60 s while never synced, off once synced; paused in hidden tabs (TanStack default).
- **Fail closed (RW-7).** `usePosMenu().statusKnown / statusError`; `useMenuCanEdit` is false until known.
  MenuEditor shows the loader (or the status error + retry) before any tab, editor or Stock redirect; AddonLibrary
  waits, and both add-on pages go back to the menu on a status error; AddonFormPage's Save waits for the status.
- **RW-9:** `fetchCategories` remembers a forced reload asked for mid-load (module flag) and drops a response whose
  outlet changed, then reloads. **RW-10 / RW-11:** Change POS sends no per-outlet ids and no longer shows them
  (decision 9, nothing else built); its save also invalidates `POS_MENU_KEY` and resets the menu store; MenuEditor
  reverts stale unsaved edits once the menu is POS-managed.
- **Low items done:** RW-13 (outlet POS row labelled "POS"), RW-14 (provider-required message via i18n), RW-15
  (shadcn Button in BrandPosDialog footer and "Change POS"), RW-17 (logout removes `brandOnboardingData`),
  RW-18 (comments touched here updated). Not done: RW-16 (order `posPush` race, unverified), RW-19 (product decision).
- Lessons: a field that routes orders to a third party must never be partner-writable; and any gate derived from a
  query must treat "loading" and "error" as closed, not as "false".

## 2026-12-19 — Merchant ID never editable after creation; "hidden until sync" line; shared support contact

Why: user decisions U1/U4/U5 (round U, 2026-12-19). A merchant ID routes orders to the POS, so editing it after
creation (even until UStart locks it) invited mismatches; the lock-409 dance only existed to patch that.
- **U1.** The merchant ID is typed once: onboarding (RestaurantInfo → AboutRestaurant submit) and AddRestaurantForm in
  create mode. `PosMerchantIdField` with `readOnly` now renders plain text (label + value); EditRestaurantModal and
  AddRestaurantForm (edit mode) use that, never send `posMerchantId`, and no longer treat it as required. Create-time
  validation (required + 400 POS_MERCHANT_ID_INVALID on the field) is unchanged. Outlet detail shows it as an
  `InfoField` (generic "POS merchant ID" label) only when saved.
  Removed: `OutletInfo/PosMerchantIdRow.tsx` (edit dialog), `useSavePosMerchantId`, `outletInfoApi.updatePosMerchantId`
  + `PosMerchantIdSaved`, `isPosMerchantIdLocked(Error)`, `POS_MERCHANT_ID_LOCKED_KEY`, i18n `posMerchantIdLocked`
  (en+hi). Backend PUT /restaurants/{id}/pos-merchant-id is now unused by this app.
- **U4.** MenuEditor's "Not synced yet" body (outlet view, `firstSyncPending` = never synced via `posSyncState`) adds
  `dashboard.menuEditor.pos.hiddenUntilSync` (en+hi). No other tips.
- **U5.** New `utils/supportContact.ts` (email + phone) used by `pages/HelpCenter.tsx` (was hard-coded) and the
  "Contact UStart" step of `PosActivationDialog`. NOTE: the phone value (+91 98765 43210) looks like a placeholder -
  confirm the real number; fixing it in the one constant fixes both places.
- Not built/linted/tested (no npm allowed this session): run `npm run lint && npm run build`.

## 2026-12-19 — Change POS collects merchant IDs again (user decision Q1)

Why: the outlet-page merchant-ID editor was removed (the ID is never editable once entered), so the 2026-12-18 note
"entered on its own outlet page" left no place to enter it after a POS switch.
- `BrandPosDialog`: when the chosen provider has `requiresOutletRef` and differs from the brand's current
  `posProviderId`, one required merchant-ID input per outlet (`PosMerchantIdField`, label from `posMerchantIdLabel`)
  and a line `dashboard.outletInfo.brand.pos.linkAfterApproval` (en+hi). Request: `PUT /api/v1/brands/pos`
  `{ usesPos, posProviderId|posProviderName, outlets?: [{ restroId, posMerchantId }] }` - `outlets` only in that case;
  never a restID/posStoreRef.
- 400 POS_MERCHANT_ID_INVALID with `details.restroIds` marks those outlets' inputs; other errors stay a toast.
- Not built/linted (no npm this session): run `npm run lint && npm run build`.

### 2026-12-21 — build fixes after the POS round
- `useOfferMenuCategories` passed `fetchCategories` straight to `queryFn`; once `fetchCategories(restroId?)` gained a
  parameter, TanStack's query context landed in `restroId` (TS2769). Lesson: always wrap API calls in `queryFn: () => fn()`
  so a later optional parameter can't silently receive the context.
- `PosMerchantIdField.required` is optional now: the read-only view (U1) has no required mark.

### 2026-12-21 — Menu editor infinite scroll (user request)
- Root cause of "only the first 5 dishes": the backend serializes pages VIA_DTO (`{content, page:{number,totalPages}}`),
  but `fetchCategoryItems` read top-level `totalPages` / `pageable.pageNumber` → always "page 1 of 1", so
  `hasMore` was false and the next page was never requested. Now reads `page.*` (legacy fields as fallback).
  Lesson: any new paged call must read `response.page`.
- `MenuItemList` now loads the next page when 60% of the loaded list is scrolled into view (`SCROLL_LOAD_THRESHOLD`,
  onScroll of the item panel), and keeps loading while a short page can't fill the panel. The bottom-sentinel
  IntersectionObserver was removed.

### 2026-12-22 — BOGO page loads the outlet's own menu
- POS brands have a menu per outlet and none brand-wide, so the categories call without `restroId` came back empty.
  The BOGO page now passes the outlet for categories and dishes (`useOfferMenuCategories(restroId)`).
- "All Locations" on the BOGO and Item Level Discount pages shows an outlet list (`OfferOutletPicker`) that sets the
  header's selection.
- Item Level Discount still reads the brand-wide menu: the backend refuses price edits on a POS menu (403).

### 2026-12-22 — Order cards: short IDs, discount tooltip, layout
- Partners see only the part of an order ID after the date (`shortOrderId`, "#KQM4821"; "#JFZ0TV" before 2026-12-26); API calls, links and keys still
  use the full ID. Order History shows and searches by the full ID (user decision).
- The discount shows only in the "Total Bill" tooltip on every card (`TotalBill`), no longer as an item row.
- Cards use three columns from `xl` (the sidebar takes 256px, so `md` was too narrow and the POS badge overlapped).
