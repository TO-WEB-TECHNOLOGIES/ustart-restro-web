import { useState, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Loader2, ArrowRight, FileUp, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/context/AuthContext";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { restaurantService } from "@/api/restaurantService";
import { type Restaurant } from "@/types/restaurantTypes";
import { RestaurantCard } from "./RestaurantCard";
import { AddRestaurantCard } from "./AddRestaurantCard";
import { AddRestaurantForm } from "./AddRestaurantForm";
import { useOnboardingStore } from "../store/useOnboardingStore";
import { BulkScheduleModal } from "./common/BulkScheduleModal";
import { useErrorScrollObserver } from "../utils/errorScrollObserver";
import { useScrollToTop } from "@/hooks/useScrollToTop";
import { type RestroDay } from "@/types/restaurantTypes";
import { usePosMenu } from "@/features/dashboard/hooks/usePosMenu";
import { useBrandPosOnboarding } from "@/features/dashboard/hooks/useOutletInfo";
import { onboardingService } from "../api/onboardingService";
import { PosActivationDialog } from "./common/PosActivationDialog";

// --- Main Component ---

export const CompleteSetup = () => {
  const { t } = useTranslation();
  const { isMultipleRestro, setIsMultipleRestro, user, refreshSession, login } =
    useAuth();
  // 2026-12-12 (backend ARCHITECTURE_REVIEW M56, user change 3): when the brand's POS manages the menu (decided by
  // the provider's data on the backend, never its name) there is no menu step.
  // 2026-12-18 (user decisions 3-4, review RW-8): "Activate Brand" no longer activates a POS brand - UStart does,
  // once it has set the outlet up with the POS. The partner stays on this page (dashboard locked) and sees only
  // their own steps (PosActivationDialog). The final button waits for the POS status, so a slow or failed status
  // call can no longer send a POS brand to the menu step.
  const {
    posManaged, statusKnown: posStatusKnown, statusError: posStatusError, refetch: refetchPosStatus,
  } = usePosMenu();
  const [showPosActivation, setShowPosActivation] = useState(false);
  const { data: posOnboarding } = useBrandPosOnboarding(posManaged);
  // 2026-12-18 (decision 3): UStart activated the brand (GET /brands posOnboarding = ACTIVE, polled while waiting).
  // A token refresh carries the ACTIVE brand status, which unlocks the dashboard; then go there. Once only.
  const posActivationHandled = useRef(false);
  const [initialIsMultipleRestro] = useState(isMultipleRestro);
  const navigate = useNavigate();

  useEffect(() => {
    if (posOnboarding !== "ACTIVE" || posActivationHandled.current) return;
    posActivationHandled.current = true;
    refreshSession()
      .then((status) => {
        if (status === "ACTIVE") navigate("/dashboard", { replace: true });
      })
      .catch((err) => console.error("Failed to refresh session after POS activation", err));
  }, [posOnboarding, refreshSession, navigate]);

  // View state: 'list' is the main dashboard, 'add' is the new form
  const [view, setView] = useState<"list" | "add">("list");
  useScrollToTop(view);

  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);

  useErrorScrollObserver();
  const [schedules, setSchedules] = useState<Record<string, RestroDay[]>>({});
  const [isLoadingRestros, setIsLoadingRestros] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [activeTab, setActiveTab] = useState<"single" | "multi">(
    isMultipleRestro ? "multi" : "single",
  );
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [isBulkScheduleModalOpen, setIsBulkScheduleModalOpen] = useState(false);
  const { associatedUsers, setAssociatedUsers } = useOnboardingStore();

  const allSchedulesVerified =
    restaurants.length > 0 &&
    restaurants.every((restro) => {
      const restroDays = schedules[restro.restroId] || [];
      return restroDays.some((d) => !d.isClosed);
    });

  // Fetch Restaurants and Associated Users.
  // 2026-10-19: the two requests are now independent (Promise.allSettled) - previously they
  // shared one Promise.all, so a failure of the secondary associated-users call (e.g. a token
  // without brand scope right after approval) threw away the restaurant list too and left the
  // screen empty. Only a failed restaurant fetch is surfaced to the user; the manager list just
  // stays empty.
  useEffect(() => {
    const fetchInitialData = async () => {
      setIsLoadingRestros(true);
      try {
        const [restaurantsResult, usersResult] = await Promise.allSettled([
          restaurantService.getRestaurants(),
          // Only fetch users if not already cached
          associatedUsers.length > 0
            ? Promise.resolve(associatedUsers)
            : restaurantService.getAssociatedUsers(),
        ]);

        if (usersResult.status === "fulfilled") {
          if (associatedUsers.length === 0 && Array.isArray(usersResult.value)) {
            // Filter out the current user
            const filteredUsers = usersResult.value.filter(
              (u: { userId: string }) => u.userId !== user?.id,
            );
            setAssociatedUsers(filteredUsers);
          }
        } else {
          console.error("Failed to fetch associated users", usersResult.reason);
        }

        if (restaurantsResult.status === "rejected") {
          throw restaurantsResult.reason;
        }
        const restaurants = restaurantsResult.value.content;
        setRestaurants(restaurants);

        // Fetch schedules for all restaurants
        const schedulePromises = restaurants.map((r) =>
          restaurantService.getSchedule(r.restroId).catch(() => null),
        );
        const scheduleResults = await Promise.all(schedulePromises);

        const newSchedules: Record<string, RestroDay[]> = {};
        restaurants.forEach((r, idx) => {
          if (scheduleResults[idx] && scheduleResults[idx].data?.days) {
            newSchedules[r.restroId] = scheduleResults[idx].data.days;
          } else {
            // Default 7-day schedule array
            newSchedules[r.restroId] = [];
          }
        });
        setSchedules(newSchedules);

        // Expand all by default (as per original RestaurantCard behavior)
        const initialExpanded = restaurants.reduce(
          (acc: Record<string, boolean>, restro: Restaurant) => {
            acc[restro.restroId] = true;
            return acc;
          },
          {},
        );
        setExpandedIds(initialExpanded);
      } catch (error) {
        console.error("Failed to fetch initial data", error);
        toast.error(
          t(
            "onboarding.restaurant.complete.error.fetchFailed",
            "Failed to load your restaurants. Please refresh the page.",
          ),
        );
      } finally {
        setIsLoadingRestros(false);
      }
    };
    fetchInitialData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setAssociatedUsers, associatedUsers.length, user?.id]);

  const onAddSuccess = (newRestro: Restaurant) => {
    setRestaurants((prev) => [...prev, newRestro]);
    setExpandedIds((prev) => ({ ...prev, [newRestro.restroId]: true }));
    // Track the new outlet as having no schedule first, so the "verify schedules" banner asks
    // for it instead of treating the missing entry as unknown. 2026-10-26: then fetch it - an
    // outlet added with "Same as brand" timings already has the brand's schedule, and the banner
    // should show it as verified. A 404/failure just leaves it empty, as before.
    setSchedules((prev) => ({ ...prev, [newRestro.restroId]: [] }));
    restaurantService
      .getSchedule(newRestro.restroId)
      .then((res) => {
        const days = res?.data?.days;
        if (days?.length) {
          setSchedules((prev) => ({ ...prev, [newRestro.restroId]: days }));
        }
      })
      .catch(() => undefined);
    setView("list");
    // 2026-10-19: adding a 2nd outlet switches the brand to multi-restaurant server-side
    // (isMultipleRestro claim). Refresh so the claims match; keep the user's current tab.
    const selectedMulti = isMultipleRestro;
    refreshSession()
      .then(() => setIsMultipleRestro(selectedMulti))
      .catch((err) => console.error("Failed to refresh session after adding restaurant", err));
  };

  // Prevent tab close if there are unsaved drafts
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      const hasUnsavedDrafts = Object.keys(sessionStorage).some((key) =>
        key.startsWith("draft_settings_"),
      );
      if (hasUnsavedDrafts) {
        e.preventDefault();
        e.returnValue = "";
      }
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, []);

  const handleFinalSubmit = async () => {
    // 2026-12-18 (review RW-8): without the POS status we can't tell the menu step from activation - retry it.
    if (!posStatusKnown) {
      void refetchPosStatus();
      toast.error(t("dashboard.statusError"));
      return;
    }

    if (restaurants.length === 0) {
      toast.error(
        t(
          "onboarding.restaurant.complete.error.noRestaurants",
          "Please add at least one restaurant to proceed",
        ),
      );
      return;
    }

    if (restaurants.length === 1 && isMultipleRestro) {
      toast.error(
        t(
          "onboarding.restaurant.complete.error.singleAsMulti",
          "You have selected 'Multiple Restaurants' but only added one. Please switch to 'Single Restaurant' or add more outlets.",
        ),
      );
      return;
    }

    if (restaurants.length > 1 && !isMultipleRestro) {
      toast.error(
        t(
          "onboarding.restaurant.complete.error.multiAsSingle",
          "You have added multiple restaurants but selected 'Single Restaurant'. Please switch to 'Multiple Restaurants'.",
        ),
      );
      return;
    }

    // Block navigation if any card has unsaved draft changes
    const hasUnsavedDrafts = Object.keys(sessionStorage).some((key) =>
      key.startsWith("draft_settings_"),
    );
    if (hasUnsavedDrafts) {
      toast.error(
        t(
          "onboarding.restaurant.complete.unsavedChanges",
          "Please save or discard all changes before proceeding",
        ),
      );
      return;
    }

    // Check if each restaurant has a schedule saved
    if (!allSchedulesVerified) {
      toast.error(
        t(
          "onboarding.restaurant.complete.schedule.error.bulkRequired",
          "Please verify schedules for all restaurants before proceeding",
        ),
      );
      setIsBulkScheduleModalOpen(true);
      return;
    }

    setIsSaving(true);
    try {
      // Sync isMultipleRestro flag if it has changed
      if (isMultipleRestro !== initialIsMultipleRestro) {
        await restaurantService.updateBrand({ isMultipleRestro });
        // 2026-10-19: refresh so the isMultipleRestro claim matches before the menu step.
        await refreshSession();
      }
      if (posManaged) {
        // 2026-12-18 (decisions 3-4): for a POS brand this only asks; UStart activates. WAITING_FOR_ACTIVATION →
        // the partner's steps, stay here (dashboard locked). ACTIVE → UStart already activated it: the fresh token
        // carries the ACTIVE brand, so go to the dashboard. The old path that took every POS brand to the
        // dashboard is gone.
        const response = await onboardingService.activateBrand();
        if (response.accessToken) {
          login(response.accessToken);
        }
        if (response.posOnboarding === "ACTIVE") {
          toast.success(t("onboarding.steps.upload.activated"));
          navigate("/dashboard", { replace: true });
        } else {
          setShowPosActivation(true);
        }
        return;
      }
      navigate("/grow-with-ustart/upload-menu");
    } catch (error: any) {
      console.error(error);
      toast.error(
        error?.response?.data?.message ||
          t(
            "onboarding.restaurant.complete.error.completeFailed",
            "Failed to complete setup. Please try again.",
          ),
      );
    } finally {
      setIsSaving(false);
    }
  };

  if (view === "add") {
    return (
      <AddRestaurantForm
        // Hours are verified on this page (Verify Schedules) before moving to the menu step.
        showTimingsSection={false}
        // 2026-11-14 (user request): a single restaurant has no Verify Schedules banner, and its
        // hours were already entered during onboarding - so the outlet created here (a brand that
        // onboarded as multi-branch, now "single") takes those hours; the form only says so.
        useOnboardingHours={!isMultipleRestro}
        onCancel={() => setView("list")}
        onSuccess={onAddSuccess}
      />
    );
  }

  // --- STANDARD LIST VIEW (Reverted to Original Style) ---
  return (
    <div className="flex flex-col h-full py-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
        <div>
          <h2 className="text-3xl font-bold text-slate-900 mb-2">
            {t("onboarding.restaurant.complete.title", "Complete Your Profile")}
          </h2>
          <p className="text-slate-500 text-lg">
            {t(
              "onboarding.restaurant.complete.subtitle",
              "Welcome back, {{name}}. Verify your restaurants to finish setup.",
              { name: user?.name },
            )}
          </p>
        </div>

        <Tabs
          value={activeTab}
          onValueChange={(v: string) => {
            const val = v as "single" | "multi";
            // Don't allow changing back to single if they have multiple restaurants
            if (val === "single" && restaurants.length > 1) {
              return;
            }
            setActiveTab(val);
            setIsMultipleRestro(val === "multi");
          }}
          className="w-full md:w-auto"
        >
          <TabsList className="bg-white border border-slate-200 p-1 rounded-xl h-12">
            <TabsTrigger
              value="single"
              className="rounded-lg px-6 data-[state=active]:bg-slate-100 data-[state=active]:shadow-none text-slate-600"
            >
              {t(
                "onboarding.restaurant.complete.singleRestro",
                "I have only single Restaurant",
              )}
            </TabsTrigger>
            <TabsTrigger
              value="multi"
              className="rounded-lg px-6 data-[state=active]:bg-slate-100 data-[state=active]:shadow-none text-slate-600"
            >
              {t(
                "onboarding.restaurant.complete.multiRestro",
                "I have More than 1 restaurant",
              )}
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      <div className="flex-1 space-y-4 flex flex-col justify-center">
        <div className="p-8 px-0 flex-grow">
          {/* 2026-10-20: hidden (not removed) - bulk upload isn't built yet (the onClick below is
              a placeholder). Change `hidden` back to `flex` to show it again. */}
          {isMultipleRestro && (
            <div className="hidden items-center justify-end gap-3 mb-8">
              <Button
                variant="outline"
                className="border-slate-300 text-slate-600 hover:bg-slate-50 rounded-xl h-11 px-6 font-medium transition-all"
                onClick={() => {
                  /* Handle bulk upload */
                }}
              >
                <FileUp className="w-4 h-4 mr-2" />
                {t("onboarding.restaurant.complete.bulkAdd", "Add in Bulk")}
              </Button>
            </div>
          )}

          {/* 2026-11-14 (user request): the schedule banner shows only for multiple restaurants. A
              single restaurant's hours are entered during onboarding (saved to its schedule at
              onboard-complete), so there's nothing left to verify here. handleFinalSubmit still
              checks the schedule and opens BulkScheduleModal if it's somehow missing. */}
          {isMultipleRestro && restaurants.length > 0 && (
            <div
              className={`mb-8 p-6 rounded-3xl flex flex-col md:flex-row items-center justify-between gap-4 animate-in fade-in slide-in-from-top-4 duration-500 border transition-all ${allSchedulesVerified ? "bg-green-50 border-green-100" : "bg-secondary-orange/5 border-secondary-orange/20"}`}
            >
              <div className="flex items-center gap-4">
                <div
                  className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${allSchedulesVerified ? "bg-green-100" : "bg-secondary-orange/10"}`}
                >
                  {allSchedulesVerified ? (
                    <CheckCircle2 className="w-6 h-6 text-green-600" />
                  ) : (
                    <Loader2 className="w-6 h-6 text-secondary-orange" />
                  )}
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900">
                    {allSchedulesVerified
                      ? t(
                          "onboarding.restaurant.complete.schedule.verifiedTitle",
                          "Schedules Verified!",
                        )
                      : t(
                          "onboarding.restaurant.complete.schedule.verifyTitle",
                          "Operational Hours Verification",
                        )}
                  </h3>
                  <p className="text-sm text-slate-500">
                    {allSchedulesVerified
                      ? t(
                          "onboarding.restaurant.complete.schedule.verifiedSubtitle",
                          "All restaurants have their opening hours configured.",
                        )
                      : t(
                          "onboarding.restaurant.complete.schedule.verifySubtitle",
                          "Please verify the opening hours for all your restaurants to continue.",
                        )}
                  </p>
                </div>
              </div>
              <Button
                onClick={() => setIsBulkScheduleModalOpen(true)}
                variant={allSchedulesVerified ? "outline" : "default"}
                className={
                  allSchedulesVerified
                    ? "border-green-200 text-green-700 hover:bg-green-100/50 rounded-xl h-12 px-8"
                    : "bg-secondary-orange hover:bg-orange-600 text-white px-8 h-12 rounded-xl shadow-lg shadow-orange-200 transition-all active:scale-95 whitespace-nowrap"
                }
              >
                {allSchedulesVerified
                  ? t("common.edit", "Edit Schedules")
                  : t(
                      "onboarding.restaurant.complete.schedule.fixButton",
                      "Fix & Verify Schedules",
                    )}
              </Button>
            </div>
          )}

          {isLoadingRestros ? (
            <div className="flex flex-col items-center justify-center py-20 gap-4">
              <Loader2 className="w-8 h-8 animate-spin text-primary-blue" />
              <p className="text-slate-400 dark:text-zinc-500 font-medium">
                {t(
                  "onboarding.restaurant.complete.loadingRestaurants",
                  "Fetching your restaurants...",
                )}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full">
              {restaurants.map((restro) => (
                <div
                  key={restro.restroId}
                  className={
                    !isMultipleRestro || expandedIds[restro.restroId]
                      ? "md:col-span-2"
                      : ""
                  }
                >
                  <div className="flex flex-col gap-6">
                    <RestaurantCard
                      restaurant={restro}
                      isExpanded={
                        !isMultipleRestro || !!expandedIds[restro.restroId]
                      }
                      onToggle={() =>
                        setExpandedIds((prev) => ({
                          ...prev,
                          [restro.restroId]: !prev[restro.restroId],
                        }))
                      }
                      showToggle={isMultipleRestro}
                      onDeleteSuccess={(id) =>
                        setRestaurants((prev) =>
                          prev.filter((r) => r.restroId !== id),
                        )
                      }
                    />
                  </div>
                </div>
              ))}

              {(isMultipleRestro || restaurants.length === 0) && (
                <AddRestaurantCard
                  onClick={() => setView("add")}
                  isMultipleRestro={isMultipleRestro}
                  restaurantsCount={restaurants.length}
                />
              )}
            </div>
          )}
        </div>

        {restaurants.length > 0 && (
          <div className="mt-auto flex justify-end pt-10">
            <Button
              size="lg"
              className="bg-slate-900 hover:bg-black text-white px-10 h-14 rounded-2xl shadow-xl shadow-slate-200 transition-all active:scale-95 group w-full md:w-auto"
              onClick={handleFinalSubmit}
              disabled={isSaving || (!posStatusKnown && !posStatusError)}
            >
              {isSaving || (!posStatusKnown && !posStatusError) ? (
                <Loader2 className="w-6 h-6 animate-spin" />
              ) : (
                <>
                  {posManaged
                    ? t("onboarding.restaurant.complete.activateBrand")
                    : t(
                        "onboarding.restaurant.complete.moveToMenu",
                        "Move to Menu",
                      )}
                  <ArrowRight className="w-5 h-5 ml-3 group-hover:translate-x-1 transition-transform" />
                </>
              )}
            </Button>
          </div>
        )}
      </div>

      {isBulkScheduleModalOpen && (
        <BulkScheduleModal
          isOpen={isBulkScheduleModalOpen}
          onClose={() => setIsBulkScheduleModalOpen(false)}
          restaurants={restaurants}
          initialSchedules={schedules}
          onSaveSuccess={(updatedSchedules) => {
            setSchedules(updatedSchedules);
          }}
        />
      )}

      <PosActivationDialog open={showPosActivation} onClose={() => setShowPosActivation(false)} />
    </div>
  );
};
