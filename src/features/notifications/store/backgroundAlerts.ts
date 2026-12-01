/**
 * 2026-12-01 (user decision): whether the "alerts with the dashboard closed" steps modal
 * (BackgroundAlertsDialog) was closed in this session. sessionStorage only: it opens again once session
 * storage is cleared (new tab / browser restart) or the user logs out (AuthContext.logout calls
 * resetBackgroundAlerts - the next login on this tab sees the steps again). Kept out of the component
 * file so Fast Refresh works.
 */
const DISMISSED_KEY = 'ustart-background-alerts-dismissed';

export const backgroundAlertsDismissed = () => {
    try {
        return sessionStorage.getItem(DISMISSED_KEY) === '1';
    } catch {
        return false;
    }
};

export const dismissBackgroundAlerts = () => {
    try {
        sessionStorage.setItem(DISMISSED_KEY, '1');
    } catch {
        // storage blocked: the modal may open again on the next load
    }
};

/** Logout: forget the dismissal (AuthContext.logout). */
export const resetBackgroundAlerts = () => {
    try {
        sessionStorage.removeItem(DISMISSED_KEY);
    } catch {
        // storage blocked: nothing stored either
    }
};
