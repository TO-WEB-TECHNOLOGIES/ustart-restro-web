import { BASE_URL, getAccessToken, refreshAccessToken } from './axios';

/**
 * 2026-11-16: minimal Server-Sent Events client over fetch, for the backend's order streams
 * (/api/v1/restro/orders/stream and /counts/stream).
 *
 * Why not the browser's EventSource: it can't send the Authorization header, and the backend takes the
 * JWT from that header only (decided with the backend, no token-in-URL). Why not a library
 * (@microsoft/fetch-event-source): this is ~100 lines and avoids a new dependency for one feature.
 *
 * Behaviour:
 * - sends the current access token; a 401/403 at connect triggers the shared token refresh, then reconnects;
 *   refused again right after a refresh (e.g. 403: no access to that outlet) = stop, no retry loop;
 * - the server ends a stream when the token it was opened with expires (max 1 h): we reconnect at once,
 *   and the fresh snapshot resyncs the screen;
 * - network/5xx errors reconnect with backoff (1 s, 2 s, 5 s, 10 s, then every 30 s);
 * - returns a close function; call it on unmount / scope change. Nothing reconnects after close.
 */
export interface SseHandlers {
    /** One event: its name ("message" if unnamed) and raw data string. */
    onEvent: (event: string, data: string) => void;
    /** Connection state changes, for the live indicator / reconnect banner (2026-11-16). */
    onStatus?: (status: StreamStatus) => void;
}

/**
 * connecting: first attempt in progress; live: stream open; reconnecting: dropped, retrying on its own
 * (backoff); stopped: gave up (access refused after a token refresh) - only a manual reconnect helps.
 */
export type StreamStatus = 'connecting' | 'live' | 'reconnecting' | 'stopped';

const BACKOFF_MS = [1000, 2000, 5000, 10000, 30000];

export const openSse = (path: string, handlers: SseHandlers): (() => void) => {
    let closed = false;
    let controller: AbortController | null = null;
    let attempt = 0;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let refreshedSinceConnect = false;

    const scheduleReconnect = (immediate: boolean) => {
        if (closed) return;
        handlers.onStatus?.('reconnecting');
        const delay = immediate ? 0 : BACKOFF_MS[Math.min(attempt, BACKOFF_MS.length - 1)];
        attempt += 1;
        retryTimer = setTimeout(connect, delay);
    };

    const connect = async () => {
        if (closed) return;
        controller = new AbortController();
        try {
            const token = getAccessToken();
            const response = await fetch(`${BASE_URL}${path}`, {
                headers: {
                    Accept: 'text/event-stream',
                    ...(token ? { Authorization: `Bearer ${token}` } : {}),
                },
                signal: controller.signal,
            });
            if (response.status === 401 || response.status === 403) {
                if (refreshedSinceConnect) {
                    closed = true; // a fresh token didn't help: access is denied, don't hammer the server
                    handlers.onStatus?.('stopped');
                    return;
                }
                refreshedSinceConnect = true;
                // Token expired or missing: refresh once (shared with axios), then reconnect.
                try {
                    await refreshAccessToken();
                    scheduleReconnect(true);
                } catch {
                    // Refresh failed: the session is over; axios' interceptor handles logout on the next API call.
                    closed = true;
                    handlers.onStatus?.('stopped');
                }
                return;
            }
            if (!response.ok || !response.body) {
                scheduleReconnect(false);
                return;
            }
            attempt = 0;
            refreshedSinceConnect = false;
            handlers.onStatus?.('live');
            await readEvents(response.body, handlers);
            // Server closed the stream normally (token expiry): reconnect straight away.
            scheduleReconnect(true);
        } catch {
            if (closed) return; // aborted by close()
            scheduleReconnect(false);
        }
    };

    handlers.onStatus?.('connecting');
    connect();

    return () => {
        closed = true;
        if (retryTimer) clearTimeout(retryTimer);
        controller?.abort();
    };
};

/** Parses the text/event-stream body: "event:" / "data:" lines, blank line = dispatch, ":" = comment. */
const readEvents = async (body: ReadableStream<Uint8Array>, handlers: SseHandlers) => {
    const reader = body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let eventName = 'message';
    let dataLines: string[] = [];

    for (;;) {
        const { value, done } = await reader.read();
        if (done) return;
        buffer += decoder.decode(value, { stream: true });
        let newline: number;
        while ((newline = buffer.indexOf('\n')) >= 0) {
            const line = buffer.slice(0, newline).replace(/\r$/, '');
            buffer = buffer.slice(newline + 1);
            if (line === '') {
                if (dataLines.length > 0) {
                    handlers.onEvent(eventName, dataLines.join('\n'));
                }
                eventName = 'message';
                dataLines = [];
            } else if (line.startsWith(':')) {
                // heartbeat comment (":hb"): keeps the connection alive, nothing to do
            } else if (line.startsWith('event:')) {
                eventName = line.slice(6).trim();
            } else if (line.startsWith('data:')) {
                dataLines.push(line.slice(5).replace(/^ /, ''));
            }
        }
    }
};
