import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { errorMessage, mochiWorldApi } from '../../api/mochiWorld.js';

export const STATE_LABEL = { ACTIVE: 'Focusing', PAUSED: 'Paused', BREAK: 'On a break' };
const SYNC_MS = 30_000;

export function formatClock(ms) {
    const total = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(total / 3600);
    const m = String(Math.floor((total % 3600) / 60)).padStart(2, '0');
    const s = String(total % 60).padStart(2, '0');
    return h ? `${h}:${m}:${s}` : `${m}:${s}`;
}

// The student's one open focus session. The server is authoritative: the
// client only animates the timer between syncs, using the server snapshot plus
// local time elapsed since it arrived. Used by the planner and the cafe HUD.
export function useFocusSession({ onSessionClosed } = {}) {
    const [snapshot, setSnapshot] = useState(null);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [now, setNow] = useState(() => Date.now());
    const closedRef = useRef(onSessionClosed);
    useEffect(() => { closedRef.current = onSessionClosed; }, [onSessionClosed]);

    const adopt = useCallback(session => setSnapshot(session ? { session, receivedAt: Date.now() } : null), []);

    // Re-sync from the server on load, periodically and when the tab becomes
    // visible, so other tabs and devices converge on the same session state.
    const sync = useCallback(() => mochiWorldApi.activeSession().then(result => {
        adopt(result.session);
        if (result.expired) {
            toast.info('Your unattended focus session was closed automatically.');
            closedRef.current?.();
        }
    }, error => toast.error(errorMessage(error, 'Could not load your focus session.')))
        .finally(() => setLoading(false)), [adopt]);

    useEffect(() => {
        sync();
        const interval = setInterval(sync, SYNC_MS);
        const onVisible = () => { if (document.visibilityState === 'visible') sync(); };
        document.addEventListener('visibilitychange', onVisible);
        return () => { clearInterval(interval); document.removeEventListener('visibilitychange', onVisible); };
    }, [sync]);

    useEffect(() => {
        if (snapshot?.session.state !== 'ACTIVE') return undefined;
        const tick = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(tick);
    }, [snapshot]);

    const session = snapshot?.session ?? null;
    const plannedMs = session ? session.plannedMinutes * 60_000 : 0;
    const focusMs = session ? Math.min(plannedMs, session.focusMs
        + (session.state === 'ACTIVE' ? Math.max(0, now - snapshot.receivedAt) : 0)) : 0;
    const finished = Boolean(session) && focusMs >= plannedMs - 1000;

    const run = useCallback(async task => {
        setBusy(true);
        try {
            await task();
        } catch (error) {
            const latest = error?.response?.data?.error?.details?.session;
            if (latest) adopt(['ACTIVE', 'PAUSED', 'BREAK'].includes(latest.state) ? latest : null);
            toast.error(errorMessage(error));
        } finally {
            setBusy(false);
        }
    }, [adopt]);

    const act = useCallback((action, extra = {}) => run(async () => {
        const result = await mochiWorldApi.sessionAction(session.id, action, { expectedVersion: session.version, ...extra });
        if (['COMPLETED', 'ENDED_EARLY', 'EXPIRED'].includes(result.session.state)) {
            adopt(null);
            toast.success(result.session.state === 'COMPLETED'
                ? `Session complete: ${result.session.creditedFocusMinutes} focus minutes recorded.`
                : `Session ended: ${result.session.creditedFocusMinutes} focus minutes recorded.`);
            closedRef.current?.();
        } else {
            adopt(result.session);
        }
    }), [run, adopt, session]);

    return { session, loading, busy, focusMs, plannedMs, finished, adopt, sync, run, act };
}
