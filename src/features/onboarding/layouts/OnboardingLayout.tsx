import { useState, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/hooks/useLanguage";
import { useScrollToTop } from "@/hooks/useScrollToTop";
import { useOnboardingStore } from "../store/useOnboardingStore";
import { useErrorScrollObserver } from "../utils/errorScrollObserver";
import { Outlet, useNavigate, useLocation } from "react-router-dom";
import {
  HelpCircle,
  LogOut,
  Store,
  User,
  FileText,
  Utensils,
  Globe,
  Lock,
  Hourglass,
  PlusCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/ui/logo";
import { LogoutConfirmationModal } from "@/components/ui/logout-confirmation-modal";

export const OnboardingLayout = () => {
  const { t } = useTranslation();
  const { logout } = useAuth();
  const { language, changeLanguage } = useLanguage();
  const navigate = useNavigate();
  const location = useLocation();
  const { currentStep, setCurrentStep, reset, isEditing, setIsEditing } =
    useOnboardingStore();
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const { status } = useAuth();

  useScrollToTop(location.pathname);

  // Observe submission validation errors and scroll to the first invalid field
  useErrorScrollObserver();

  // Redirect to verification if status is APPROVAL_PENDING
  useEffect(() => {
    // Debugging logs
    console.log("OnboardingLayout Redirect Check:", {
      status,
      path: location.pathname,
      isEditing,
    });

    if (location.pathname.includes("/help")) {
      return;
    }

    if (
      (status === "APPROVAL_PENDING" || status === "ACTION_REQUIRED") &&
      !isEditing &&
      !location.pathname.includes("/verification")
    ) {
      console.log("Redirecting to verification...");
      navigate("/grow-with-ustart/verification", { replace: true });
    } else if (
      (status === "APPROVED_BUT_MENU_PENDING" || status === "APPROVED") &&
      !location.pathname.includes("/complete") &&
      !location.pathname.includes("/upload-menu")
    ) {
      // 2026-10-20: no longer skipped while isEditing. isEditing (persisted in sessionStorage)
      // stayed true after an abandoned "Edit Application", so once the brand was approved this
      // redirect never fired: Verification stayed up on refresh, and only logout (which resets
      // the store) got the partner to the next step. An application can't be edited once
      // approved, so any leftover edit mode is cleared here as well.
      if (isEditing) setIsEditing(false);
      console.log("Redirecting to completion flow...");
      navigate("/grow-with-ustart/complete", { replace: true });
    }
  }, [status, location.pathname, navigate, isEditing, setIsEditing]);

  const isUploadMenu = location.pathname.includes("/upload-menu");
  // 2026-11-14 (user request): Complete Setup (restaurant list + Add Restaurant form) spans the
  // full content width so its edges line up with the header, instead of the 4xl centred box the
  // single-form steps use - the form is two-column and the list is a card grid.
  const isCompleteSetup = location.pathname.endsWith("/complete");

  useEffect(() => {
    const path = location.pathname;
    if (path.includes("/personal-info")) {
      setCurrentStep(1);
    } else if (path.includes("/restaurant-info")) {
      setCurrentStep(2);
    } else if (path.includes("/documents")) {
      setCurrentStep(3);
    } else if (path.includes("/verification")) {
      setCurrentStep(4);
    } else if (path.includes("/complete")) {
      setCurrentStep(5);
    } else if (path.includes("/upload-menu")) {
      setCurrentStep(6);
    }
  }, [location.pathname, setCurrentStep]);
  /**
   * Strictly enforce light mode for this page only.
   */
  useEffect(() => {
    const root = window.document.documentElement;
    const originalClasses = Array.from(root.classList);
    const isDark = root.classList.contains("dark");

    // Force light mode
    root.classList.remove("dark");
    root.classList.add("light");

    return () => {
      // Restore original theme state
      root.classList.remove("light");
      if (isDark) {
        root.classList.add("dark");
      } else {
        // If it wasn't dark, it might have been light or system-resolved light.
        // We restore whatever classes were there except the one we definitely added.
        originalClasses.forEach((cls) => root.classList.add(cls));
      }
    };
  }, []);
  const handleLogout = () => {
    // isEditing means the onboarding store is being reused as a scratch buffer to edit an
    // already-active restaurant's info - that draft shouldn't survive a logout. A genuine
    // in-progress signup (isEditing false) is left alone: logout() clears every other
    // store, but the mismatch check in AuthContext.initializeAuth is what decides whether
    // this one gets cleared on the next login.
    if (isEditing) {
      reset();
    }
    logout();
    navigate("/", { replace: true });
  };

  const steps = [
    {
      id: 1,
      icon: User,
      label: t("onboarding.steps.personal.title"),
      subLabel: t("onboarding.steps.personal.subtitle"),
    },
    {
      id: 2,
      icon: Store,
      label: t("onboarding.steps.restaurant.title"),
      subLabel: t("onboarding.steps.restaurant.subtitle"),
    },
    {
      id: 3,
      icon: FileText,
      label: t("onboarding.steps.documents.title"),
      subLabel: t("onboarding.steps.documents.subtitle"),
    },
    {
      id: 4,
      icon: Hourglass,
      label: t("onboarding.steps.verification.title"),
      subLabel: status?.startsWith("APPROVED")
        ? t("onboarding.steps.verification.verified")
        : t("onboarding.steps.verification.subtitle"),
    },
    {
      id: 5,
      icon: Utensils,
      label: t("onboarding.steps.menu.title"),
      subLabel: t("onboarding.steps.menu.subtitle"),
    },
    {
      id: 6,
      icon: PlusCircle,
      label: t("onboarding.steps.upload.title"),
      subLabel: t("onboarding.steps.upload.subtitle"),
    },
  ];

  const toggleLanguage = () => {
    const newLang = language === "en" ? "hi" : "en";
    changeLanguage(newLang);
  };

  return (
    <div className="flex min-h-screen font-sans">
      {/* Sidebar */}
      <div className="w-80 bg-primary-blue text-background-white p-8 flex flex-col fixed h-full z-10 hidden md:flex">
        <div className="flex items-center gap-2 mb-12">
          <Logo color="#FFFFFF" />
        </div>

        <div className="space-y-8 relative">
          {/* Vertical Line */}
          <div className="absolute left-4 top-4 bottom-4 w-0.5 bg-slate-700/50 -z-10"></div>

          {steps.map((step) => {
            const isActive = currentStep === step.id;
            const isCompleted = currentStep > step.id;

            return (
              <div
                key={step.id}
                className={`flex items-start gap-4 ${isActive || isCompleted ? "opacity-100" : "opacity-90"}`}
              >
                <div
                  className={`
                                    w-8 h-8 rounded-full flex items-center justify-center shrink-0 border-2 transition-colors
                                    ${
                                      isActive
                                        ? "bg-secondary-orange border-secondary-orange text-background-white"
                                        : isCompleted
                                          ? "bg-green-500 border-green-500 text-background-white"
                                          : "bg-primary-blue border-slate-600 text-slate-400 opacity-100"
                                    }
                                `}
                >
                  {isCompleted ? (
                    <span className="text-sm font-bold">✓</span>
                  ) : (
                    <span className="text-sm font-bold opacity-100">
                      {step.id}
                    </span>
                  )}
                </div>
                <div>
                  <h3
                    className={`font-medium ${isActive ? "text-background-white" : "text-slate-300"}`}
                  >
                    {step.label}
                  </h3>
                  <p className="text-xs text-slate-400">{step.subLabel}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 md:ml-80 bg-[#f8fafc] flex flex-col">
        {/* Header */}
        <div className="h-16 bg-background-white flex items-center justify-end px-8 gap-6 sticky top-0 z-20 shadow-sm">
          <Button
            variant="ghost"
            className="text-slate-500 hover:text-slate-900 gap-2 text-sm font-medium"
            onClick={() => navigate("/help")}
          >
            <HelpCircle className="w-4 h-4" />
            {t("onboarding.header.help")}
          </Button>

          {/* Language Pill */}
          <Button
            variant="outline"
            className="flex bg-transparent border-slate-300 text-slate-600 hover:bg-slate-100 gap-2 rounded-full px-4 h-9"
            onClick={toggleLanguage}
          >
            <Globe className="w-4 h-4" />
            <span>{t("landing.nav.languageToggle")}</span>
          </Button>

          <Button
            variant="ghost"
            className="text-slate-500 hover:text-slate-900 gap-2 text-sm font-medium"
            onClick={() => {
              const hasUnsaved = Object.keys(sessionStorage).some((key) =>
                key.startsWith("draft_settings_"),
              );
              if (hasUnsaved) {
                setShowLogoutConfirm(true);
              } else {
                handleLogout();
              }
            }}
          >
            <LogOut className="w-4 h-4 ml-1" />
            {t("onboarding.header.logout")}
          </Button>
        </div>

        {/* Content Area */}
        <div
          className={`${isUploadMenu ? "p-0" : "p-8 flex flex-grow items-center justify-center"}`}
        >
          {isUploadMenu ? (
            <Outlet />
          ) : (
            // Single source of truth for step-screen width - individual step
            // components no longer declare their own max-w/mx-auto. Complete Setup: full width.
            <div className={isCompleteSetup ? "w-full self-start" : "w-full max-w-4xl mx-auto"}>
              <Outlet />
            </div>
          )}
        </div>
        {!isUploadMenu && (
          <div className="flex justify-center items-center gap-2 text-xs text-slate-400 mb-4">
            <Lock className="w-3 h-3" />
            {t("onboarding.personal.secureText")}
          </div>
        )}
      </div>

      <LogoutConfirmationModal
        isOpen={showLogoutConfirm}
        onClose={() => setShowLogoutConfirm(false)}
        onConfirm={handleLogout}
        hasUnsavedChanges={Object.keys(sessionStorage).some((key) =>
          key.startsWith("draft_settings_"),
        )}
      />
    </div>
  );
};
