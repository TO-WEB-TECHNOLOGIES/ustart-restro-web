import { useAuth } from "@/context/AuthContext";
import { useRestaurantDetails } from "../hooks/useDashboardData";
import { Outlet, useNavigate } from "react-router-dom";
import { useState } from "react";
import { DashboardSidebar } from "../components/DashboardSidebar";
import { DashboardHeader } from "../components/DashboardHeader";
import { LogoutConfirmationModal } from "@/components/ui/logout-confirmation-modal";
import { useOrderCountsStream } from "../hooks/useOrdersData";
import { NotificationPermissionBanner } from "@/features/notifications/components/NotificationPermissionBanner";
import { usePushNotifications } from "@/features/notifications/hooks/usePushNotifications";
import { DeactivatedOffersDialog } from "../components/offers/DeactivatedOffersDialog";

export const DashboardLayout = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  // Initial Data Fetch & Background Services
  useRestaurantDetails();
  // 2026-11-16: live sidebar order counts for the outlet chosen in the header (replaces mock polling).
  useOrderCountsStream();
  // 2026-12-01: web push (new order, accept reminder, cancellation): token registration + in-tab toasts.
  usePushNotifications();

  const handleLogout = () => {
    // logout() clears the draft_settings_ sessionStorage keys and every dashboard store.
    logout();
    navigate("/");
    setShowLogoutConfirm(false);
  };

  return (
    <div className="min-h-screen bg-orange-50/30 dark:bg-slate-950 md:flex transition-colors duration-300 relative w-screen overflow-hidden sm:max-h-screen">
      {/* Desktop & Mobile Sidebar */}
      <DashboardSidebar
        isOpen={isMobileMenuOpen}
        onClose={() => setIsMobileMenuOpen(false)}
        onLogoutClick={() => {
          const hasUnsaved = Object.keys(sessionStorage).some((key) =>
            key.startsWith("draft_settings_"),
          );
          if (hasUnsaved) {
            setShowLogoutConfirm(true);
          } else {
            handleLogout();
          }
        }}
      />

      {/* 2026-11-12: from sm up the shell is capped at the screen height (sm:max-h-screen +
          overflow-hidden), but this column could still grow with its content, so the bottom of every
          page (by the header's height) was cut off and unreachable - pages "stuck" to the bottom edge.
          sm:h-screen pins the column to the screen and min-h-0 lets <main> shrink and scroll inside it.
          Below sm the shell isn't capped and the page scrolls as before. */}
      <div className="flex-1 flex flex-col min-h-screen sm:h-screen min-w-0">
        {/* Fixed/Sticky Header */}
        <DashboardHeader
          user={user || { name: "Partner" }}
          onMenuClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
        />

        {/* Main Content */}
        <main className="flex-1 min-h-0 w-full h-full overflow-x-hidden overflow-y-auto transition-all duration-300 ease-in-out flex flex-col">
          {/* 2026-11-30 (user request): ask to turn on browser notifications on any dashboard page;
              dismissable for the session. */}
          <NotificationPermissionBanner />
          <Outlet />
        </main>
        {/* 2026-12-04: lists offers switched off by a dish / category delete (menu editor, any page). */}
        <DeactivatedOffersDialog />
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
