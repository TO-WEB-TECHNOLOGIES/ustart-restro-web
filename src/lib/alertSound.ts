/**
 * 2026-12-01: a short two-tone chime for order alerts on an open dashboard (usePushNotifications), made with
 * the Web Audio API so there's no sound file to ship. Browsers only play audio after the user has
 * interacted with the page; before that this is silently skipped (the toast still shows).
 */
let ctx: AudioContext | null = null;

export const playAlertChime = () => {
    try {
        const AudioCtx = window.AudioContext
            ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        ctx = ctx ?? new AudioCtx();
        if (ctx.state === 'suspended') void ctx.resume();
        const start = ctx.currentTime;
        [880, 1320].forEach((freq, i) => {
            const osc = ctx!.createOscillator();
            const gain = ctx!.createGain();
            osc.type = 'sine';
            osc.frequency.value = freq;
            const t0 = start + i * 0.18;
            gain.gain.setValueAtTime(0.0001, t0);
            gain.gain.exponentialRampToValueAtTime(0.25, t0 + 0.02);
            gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.16);
            osc.connect(gain).connect(ctx!.destination);
            osc.start(t0);
            osc.stop(t0 + 0.17);
        });
    } catch {
        // Audio blocked or unsupported - the toast is enough.
    }
};
