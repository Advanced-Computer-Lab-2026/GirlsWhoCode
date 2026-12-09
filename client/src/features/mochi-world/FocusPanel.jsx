import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '../../components/ui/button.jsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/card.jsx';
import { Input } from '../../components/ui/input.jsx';
import { errorMessage, mochiWorldApi, newRequestId } from '../../api/mochiWorld.js';

const STATE_LABEL = { ACTIVE: 'Focusing', PAUSED: 'Paused', BREAK: 'On a break' };
const SYNC_MS = 30_000;

function formatClock(ms) {
    const total = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(total / 3600);
    const m = String(Math.floor((total % 3600) / 60)).padStart(2, '0');
    const s = String(total % 60).padStart(2, '0');
    return h ? `${h}:${m}:${s}` : `${m}:${s}`;
}

// The server is authoritative. The client only animates the timer between
// syncs, using the server snapshot plus local time elapsed since it arrived.
export default function FocusPanel({ courses, goals, onSessionClosed }) {
    const [snapshot, setSnapshot] = useState(null);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [now, setNow] = useState(() => Date.now());
    const [form, setForm] = useState({ plannedMinutes: 25, courseOfferingId: '', goalId: '' });
    const [breakMinutes, setBreakMinutes] = useState(5);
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

    const session = snapshot?.session;
    const plannedMs = session ? session.plannedMinutes * 60_000 : 0;
    const focusMs = session ? Math.min(plannedMs, session.focusMs
        + (session.state === 'ACTIVE' ? Math.max(0, now - snapshot.receivedAt) : 0)) : 0;
    const finished = session && focusMs >= plannedMs - 1000;

    async function run(task) {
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
    }

    const start = event => {
        event.preventDefault();
        run(async () => {
            const result = await mochiWorldApi.startSession({
                requestId: newRequestId(), plannedMinutes: Number(form.plannedMinutes),
                courseOfferingId: form.courseOfferingId || null, goalId: form.goalId || null,
            });
            adopt(result.session);
        });
    };

    const act = (action, extra = {}) => run(async () => {
        const result = await mochiWorldApi.sessionAction(session.id, action, { expectedVersion: session.version, ...extra });
        if (['COMPLETED', 'ENDED_EARLY', 'EXPIRED'].includes(result.session.state)) {
            adopt(null);
            toast.success(result.session.state === 'COMPLETED'
                ? `Session complete: ${result.session.creditedFocusMinutes} focus minutes recorded.`
                : `Session ended: ${result.session.creditedFocusMinutes} focus minutes recorded.`);
            onSessionClosed?.();
        } else {
            adopt(result.session);
        }
    });

    const selectedGoal = goals.find(g => g.id === form.goalId);

    return (
        <Card>
            <CardHeader>
                <CardTitle>Focus session</CardTitle>
                <CardDescription>
                    Your timer keeps running across refreshes and devices. Recorded time reflects the timer, not proof of studying.
                </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                {loading ? <p className="text-sm text-muted-foreground">Loading…</p> : session ? (
                    <div className="space-y-3">
                        <div className="flex flex-wrap items-baseline gap-3">
                            <span className="text-4xl font-semibold tabular-nums" aria-live="off">{formatClock(focusMs)}</span>
                            <span className="text-sm text-muted-foreground">of {session.plannedMinutes} min · {STATE_LABEL[session.state]}</span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-muted" role="progressbar"
                            aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((focusMs / plannedMs) * 100)}>
                            <div className="h-full bg-primary transition-[width]" style={{ width: `${(focusMs / plannedMs) * 100}%` }} />
                        </div>
                        {session.courseCode && <p className="text-sm">Course: {session.courseCode}</p>}
                        {session.state === 'BREAK' && <p className="text-sm text-muted-foreground">Break planned: {session.breakPlannedMinutes} min. Paused and break time are not counted.</p>}
                        <div className="flex flex-wrap items-center gap-2">
                            {session.state === 'ACTIVE' && !finished && <>
                                <Button variant="outline" disabled={busy} onClick={() => act('pause')}>Pause</Button>
                                <label className="flex items-center gap-1 text-sm">
                                    <span className="sr-only">Break length in minutes</span>
                                    <select className="h-8 rounded-lg border bg-background px-2" value={breakMinutes}
                                        onChange={e => setBreakMinutes(Number(e.target.value))}>
                                        {[5, 10, 15, 30].map(m => <option key={m} value={m}>{m} min</option>)}
                                    </select>
                                </label>
                                <Button variant="outline" disabled={busy} onClick={() => act('break', { breakMinutes })}>Take a break</Button>
                            </>}
                            {session.state !== 'ACTIVE' && <Button disabled={busy} onClick={() => act('resume')}>Resume</Button>}
                            {finished
                                ? <Button disabled={busy} onClick={() => act('complete')}>Complete session</Button>
                                : <Button variant="destructive" disabled={busy} onClick={() => act('end')}>End early</Button>}
                        </div>
                    </div>
                ) : (
                    <form className="grid gap-3 sm:grid-cols-4 sm:items-end" onSubmit={start}>
                        <label className="grid gap-1 text-sm">
                            Minutes
                            <Input type="number" min={5} max={180} required value={form.plannedMinutes}
                                onChange={e => setForm({ ...form, plannedMinutes: e.target.value })} />
                        </label>
                        <label className="grid gap-1 text-sm">
                            Goal (optional)
                            <select className="h-8 rounded-lg border bg-background px-2" value={form.goalId}
                                onChange={e => setForm({ ...form, goalId: e.target.value, courseOfferingId: '' })}>
                                <option value="">No goal</option>
                                {goals.map(g => <option key={g.id} value={g.id}>{g.title}</option>)}
                            </select>
                        </label>
                        <label className="grid gap-1 text-sm">
                            Course (optional)
                            <select className="h-8 rounded-lg border bg-background px-2" disabled={Boolean(selectedGoal?.courseOfferingId)}
                                value={selectedGoal?.courseOfferingId ?? form.courseOfferingId}
                                onChange={e => setForm({ ...form, courseOfferingId: e.target.value })}>
                                <option value="">General study</option>
                                {courses.map(c => <option key={c.courseOfferingId} value={c.courseOfferingId}>{c.code} · {c.name}</option>)}
                            </select>
                        </label>
                        <Button type="submit" disabled={busy}>Start focus</Button>
                    </form>
                )}
            </CardContent>
        </Card>
    );
}
