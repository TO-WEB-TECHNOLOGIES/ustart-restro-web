/**
 * 2026-12-01: which operating system this browser runs on, so the "alerts with the dashboard closed" steps
 * (BackgroundAlertsDialog) show only this device's steps (user decision: not every OS). The browser exposes
 * the same information as the Sec-CH-UA-Platform / User-Agent request headers through
 * navigator.userAgentData and navigator.userAgent, so it's read here without a backend call. Best effort:
 * null when unsure (the dialog then shows general steps).
 */
export type ClientOs = 'windows' | 'mac' | 'linux' | 'android' | 'ios';

export const detectClientOs = (): ClientOs | null => {
    if (typeof navigator === 'undefined') return null;
    const uaData = (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData;
    const platform = (uaData?.platform || navigator.platform || '').toLowerCase();
    const ua = navigator.userAgent.toLowerCase();
    // iPadOS reports itself as a Mac; a touch screen gives it away.
    if (/iphone|ipad|ipod/.test(ua) || (platform.includes('mac') && navigator.maxTouchPoints > 1)) return 'ios';
    if (platform.includes('android') || ua.includes('android')) return 'android';
    if (platform.includes('win')) return 'windows';
    if (platform.includes('mac')) return 'mac';
    if (platform.includes('linux')) return 'linux';
    return null;
};

/**
 * OS notification settings a web page may open (the OS asks the user to confirm). Only Windows and macOS have
 * one; there is no such link for Android / iOS / Linux.
 */
export const OS_NOTIFICATION_SETTINGS: Partial<Record<ClientOs, string>> = {
    windows: 'ms-settings:notifications',
    mac: 'x-apple.systempreferences:com.apple.preference.notifications',
};
