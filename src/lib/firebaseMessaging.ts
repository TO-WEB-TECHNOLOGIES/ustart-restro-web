import { initializeApp, type FirebaseApp } from 'firebase/app';
import { deleteToken, getMessaging, getToken, isSupported, onMessage, type Messaging } from 'firebase/messaging';
import { api } from '@/api/axios';
import { notificationSupport } from './browserNotifications';

/**
 * 2026-12-01: web push for the partner dashboard (phase 2 of browser notifications). The backend sends
 * order pushes through Firebase Cloud Messaging (ustart-backend docs/integration-docs/push-notifications.md):
 * new order, accept-window reminder, order cancelled. This file is the only place that talks to Firebase.
 *
 * - Config: the Firebase web app config + VAPID key from .env (VITE_FIREBASE_*). It is public by design
 *   (it identifies the project; it grants nothing). Missing config = push stays off, nothing breaks.
 * - Service worker: public/firebase-messaging-sw.js shows the notification when no dashboard tab is visible.
 *   It can't read Vite env, so the config goes in its registration URL.
 * - Token: registered with the backend (POST /api/v1/fcm-tokens, platform WEB) on every dashboard load,
 *   which also refreshes last_seen; the backend ties it to this user's partner role. Kept in sessionStorage
 *   only so logout can remove it from the backend.
 */

const config = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string | undefined,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined,
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined,
    appId: import.meta.env.VITE_FIREBASE_APP_ID as string | undefined,
};
const VAPID_KEY = import.meta.env.VITE_FIREBASE_VAPID_KEY as string | undefined;
const TOKEN_KEY = 'ustart-push-token';

/** The payload's data (all strings), as the backend sends it. */
export interface PushData {
    type?: string;
    orderId?: string;
    title?: string;
    body?: string;
    url?: string;
    restroId?: string;
}

const isConfigured = () =>
    !!(config.apiKey && config.projectId && config.messagingSenderId && config.appId && VAPID_KEY);

let app: FirebaseApp | null = null;
let messagingPromise: Promise<Messaging | null> | null = null;

/** Firebase Messaging, or null when push can't work here (no config, unsupported browser, not HTTPS). */
const messaging = (): Promise<Messaging | null> => {
    if (!messagingPromise) {
        messagingPromise = (async () => {
            if (!isConfigured() || notificationSupport() === 'unsupported' || !(await isSupported())) {
                return null;
            }
            app = app ?? initializeApp(config);
            return getMessaging(app);
        })().catch(() => null);
    }
    return messagingPromise;
};

/** Registers our service worker with the Firebase config in its URL (a service worker can't read .env). */
const registerServiceWorker = () => {
    const params = new URLSearchParams({
        apiKey: config.apiKey!,
        projectId: config.projectId!,
        messagingSenderId: config.messagingSenderId!,
        appId: config.appId!,
    });
    return navigator.serviceWorker.register(`/firebase-messaging-sw.js?${params}`);
};

const readStoredToken = (): string | null => {
    try {
        return sessionStorage.getItem(TOKEN_KEY);
    } catch {
        return null;
    }
};

const storeToken = (token: string | null) => {
    try {
        if (token) sessionStorage.setItem(TOKEN_KEY, token);
        else sessionStorage.removeItem(TOKEN_KEY);
    } catch {
        // storage unavailable (private mode): logout just won't find a token to remove
    }
};

/**
 * Gets this browser's push token and registers it with the backend. Call once permission is 'granted'.
 * Returns false when push can't be set up here; failures are logged, never thrown (alerts are a bonus -
 * the live order stream still updates an open dashboard).
 */
export const registerPushToken = async (): Promise<boolean> => {
    if (notificationSupport() !== 'granted') return false;
    const m = await messaging();
    if (!m) return false;
    try {
        const serviceWorkerRegistration = await registerServiceWorker();
        const token = await getToken(m, { vapidKey: VAPID_KEY, serviceWorkerRegistration });
        if (!token) return false;
        await api.post('/api/v1/fcm-tokens', {
            token,
            platform: 'WEB',
            browser: navigator.userAgent.slice(0, 100),
        });
        storeToken(token);
        return true;
    } catch (err) {
        console.warn('Push notifications could not be set up', err);
        return false;
    }
};

/**
 * Logout: removes this browser's token from the backend (so this user's alerts stop here) and from Firebase.
 * Takes the access token explicitly because logout clears the in-memory one right after calling this.
 */
export const unregisterPushToken = async (accessToken: string | null) => {
    const token = readStoredToken();
    storeToken(null);
    if (!token) return;
    if (accessToken) {
        api.delete('/api/v1/fcm-tokens', {
            params: { token },
            headers: { Authorization: `Bearer ${accessToken}` },
        }).catch(() => {
            // Best effort: the backend also hands the token to whoever registers it next.
        });
    }
    const m = await messaging();
    if (m) deleteToken(m).catch(() => undefined);
};

/** Pushes that arrive while a dashboard tab is visible (the service worker handles the rest). */
export const onForegroundPush = async (handler: (data: PushData) => void): Promise<() => void> => {
    const m = await messaging();
    if (!m) return () => undefined;
    return onMessage(m, payload => handler((payload.data ?? {}) as PushData));
};
