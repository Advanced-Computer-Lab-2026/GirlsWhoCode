import { useEffect, useRef, useState } from 'react';
import { Button } from '../../components/ui/button.jsx';
import { Timer } from 'lucide-react';
import Panel from './Panel.jsx';
import CatPreview from './home/CatPreview.jsx';
import { Input } from '../../components/ui/input.jsx';
import { mochiWorldApi, newRequestId } from '../../api/mochiWorld.js';
import { formatClock, STATE_LABEL } from './useFocusSession.js';
import MochiSkeleton from './MochiSkeleton.jsx';

// The server is authoritative; timer logic lives in useFocusSession.
export default function FocusPanel({ courses, goals, focus, reading = false, planItem = null, onPlanItemUsed }) {
    const { session, loading, busy, focusMs, plannedMs, finished, adopt, run, act } = focus;
    const [form, setForm] = useState({ plannedMinutes: 25, courseOfferingId: '', goalId: '' });
    const [breakMinutes, setBreakMinutes] = useState(5);
    const [breakRemaining, setBreakRemaining] = useState(null);
    // Display-only break clock; resume is always an explicit server action.
    useEffect(() => {
        if (session?.state !== 'BREAK') { setBreakRemaining(null); return undefined; }
        const started = Date.parse(session.interruptedAt ?? '');
        const serverNow = Date.parse(session.serverNow ?? '');
        const duration = Number(session.breakPlannedMinutes) * 60000;
        if (!Number.isFinite(started) || !Number.isFinite(serverNow) || !(duration > 0)) { setBreakRemaining(null); return undefined; }
        const receivedAt = Date.now();
        const tick = () => setBreakRemaining(Math.max(0, duration - Math.max(0, serverNow - started) - (Date.now() - receivedAt)));
        tick();
        const timer = window.setInterval(tick, 1000);
        return () => window.clearInterval(timer);
    }, [session]);
    const [companion,setCompanion]=useState(null);
    useEffect(()=>{let live=true;mochiWorldApi.companion().then(value=>{if(live)setCompanion(value);},()=>{});return()=>{live=false;};},[]);
    const cardRef = useRef(null);
    // Starting from an accepted plan item: prefill its length, goal and course
    // (adjusted during render when a new item arrives), then bring the form into view.
    const [prefilledFrom, setPrefilledFrom] = useState(null);
    if (planItem && planItem !== prefilledFrom) {
        setPrefilledFrom(planItem);
        setForm({ plannedMinutes: Math.min(180, Math.max(5, planItem.endMinute - planItem.startMinute)),
            goalId: planItem.goalId ?? '', courseOfferingId: planItem.courseOfferingId ?? '' });
    }
    useEffect(() => { if (planItem) cardRef.current?.scrollIntoView?.({ block: 'nearest' }); }, [planItem]);
    const start = event => {
        event.preventDefault();
        run(async () => {
            const result = await mochiWorldApi.startSession({
                requestId: newRequestId(), plannedMinutes: Number(form.plannedMinutes),
                courseOfferingId: selectedGoal?.courseOfferingId || form.courseOfferingId || null, goalId: form.goalId || null,
                ...(planItem ? { planItemId: planItem.id } : {}),
            });
            adopt(result.session);
            onPlanItemUsed?.();
        });
    };

    const selectedGoal = goals.find(g => g.id === form.goalId);
    const next = companion?.progress?.next;

    return (
        <Panel ref={cardRef} className={`mochi-focus-panel${reading && session ? " mochi-focus-panel--reading" : ""}`} title="Focus session" icon={Timer}
            subtitle="A little time for you and your companion."
            action={session ? <span className="mochi-chip" data-tone={session.state === 'ACTIVE' ? 'pine' : 'muted'}>{STATE_LABEL[session.state]}</span> : null}>
                <details className="mochi-focus-help"><summary>About focus time</summary><p className="mochi-muted">The timer keeps running across refreshes and devices. Recorded time reflects the timer, not proof of studying. Pauses and breaks are excluded.</p></details>
                {loading ? <MochiSkeleton variant="lines" label="Loading your focus session" /> : session ? (
                    <div className="mochi-focus-active grid gap-3">
                        <div className="mochi-focus-display">
                            {companion&&<div className="mochi-focus-pet">{session.state === "ACTIVE" ? <img className="mochi-focus-sleep" alt="Mochi resting beside you" src={`/mochi-world/illustrated/cat-sleep-${["ginger","grey","black","white","calico","tabby"].includes(companion.appearance?.coat) ? companion.appearance.coat : "ginger"}.png`} /> : <CatPreview appearance={companion.appearance} equipped={companion.equipped} state="sit" size={144}/>}</div>}
                            <span className="mochi-focus-display__label">{session.courseCode || 'General study'} · {STATE_LABEL[session.state]}</span>
                            <span className="mochi-timer" aria-live="off">{formatClock(Math.max(0, plannedMs - focusMs))}</span>
                            <span className="mochi-focus-display__label">Time remaining · {session.plannedMinutes} min session</span>
                        </div>
                        <p className="mochi-focus-elapsed">{formatClock(focusMs)} focused · pauses and breaks excluded</p>
                        <div className="mochi-progress" role="progressbar" aria-label="Focus progress"
                            aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((focusMs / plannedMs) * 100)}>
                            <span style={{ width: `${Math.min(100, (focusMs / plannedMs) * 100)}%` }} />
                        </div>
                        {session.courseCode && <p className="text-sm">Course: {session.courseCode}</p>}
                        {session.state === 'BREAK' && <div className="mochi-break-clock"><span>{breakRemaining === null ? `Break planned: ${session.breakPlannedMinutes} min` : breakRemaining === 0 ? 'Break time is up' : `Break remaining · ${formatClock(breakRemaining)}`}</span><small>Resume when ready. Break time is not counted.</small></div>}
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
                                : <Button variant="destructive" disabled={busy} onClick={() => { if (window.confirm('End this focus session early?')) act('end'); }}>End early</Button>}
                        </div>
                    </div>
                ) : (
                    <form className="grid gap-3 sm:grid-cols-4 sm:items-end" onSubmit={start}>
                        <div className="mochi-focus-display sm:col-span-4" aria-hidden="true">{companion&&<div className="mochi-focus-pet"><CatPreview appearance={companion.appearance} equipped={companion.equipped} state="sit" size={144}/></div>}<span className="mochi-focus-display__label">Study together</span><span className="mochi-timer">{String(Math.max(0, Number(form.plannedMinutes) || 0)).padStart(2, '0')}:00</span><span className="mochi-focus-display__label">Ready when you are</span></div>
                        {planItem && (
                            <p className="text-sm sm:col-span-4" role="status">
                                From your plan: {planItem.date}{planItem.courseCode ? ` · ${planItem.courseCode}` : ''}.{' '}
                                <Button type="button" size="sm" variant="ghost" onClick={() => onPlanItemUsed?.()}>Clear</Button>
                            </p>
                        )}
                        <label className="grid min-w-0 gap-1 text-sm">
                            Minutes
                            <Input type="number" min={5} max={180} required value={form.plannedMinutes}
                                onChange={e => setForm({ ...form, plannedMinutes: e.target.value })} />
                        </label>
                        <label className="grid min-w-0 gap-1 text-sm">
                            Goal (optional)
                            <select className="h-8 w-full min-w-0 rounded-lg border bg-background px-2" value={form.goalId}
                                onChange={e => setForm({ ...form, goalId: e.target.value, courseOfferingId: '' })}>
                                <option value="">No goal</option>
                                {goals.map(g => <option key={g.id} value={g.id}>{g.title}</option>)}
                            </select>
                        </label>
                        <label className="grid min-w-0 gap-1 text-sm">
                            Course (optional)
                            <select className="h-8 w-full min-w-0 rounded-lg border bg-background px-2" disabled={Boolean(selectedGoal?.courseOfferingId)}
                                value={selectedGoal?.courseOfferingId ?? form.courseOfferingId}
                                onChange={e => setForm({ ...form, courseOfferingId: e.target.value })}>
                                <option value="">General study</option>
                                {courses.map(c => <option key={c.courseOfferingId} value={c.courseOfferingId}>{c.code} · {c.name}</option>)}
                            </select>
                        </label>
                        <Button type="submit" size="lg" disabled={busy}><Timer /> Start focus</Button>
                    </form>
                )}
            {next && <div className="mochi-focus-reward"><span>Next discovery · <strong>{next.name}</strong></span><span>{next.pointsToGo} study points to go</span></div>}
        </Panel>
    );
}
