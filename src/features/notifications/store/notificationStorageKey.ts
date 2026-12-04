/**
 * 2026-12-04: localStorage key of the bell's notification list (useNotificationInbox). In its own file so
 * api/axios.ts can clear it on a forced logout without importing the store.
 */
export const NOTIFICATIONS_STORAGE_KEY = 'ustart-notifications';
