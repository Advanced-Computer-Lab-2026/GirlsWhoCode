import { useEffect, useRef, useState } from 'react';
import { Button } from '../../components/ui/button.jsx';
import { BookOpen, Timer } from 'lucide-react';
import Panel from './Panel.jsx';
import CatPreview from './home/CatPreview.jsx';
import { Input } from '../../components/ui/input.jsx';
import { mochiWorldApi, newRequestId } from '../../api/mochiWorld.js';
import { formatClock, STATE_LABEL } from './useFocusSession.js';
import MochiSkeleton from './MochiSkeleton.jsx';

const SLEEP_COATS = ['ginger', 'grey', 'black', 'white', 'calico', 'tabby'];

// Display-only break clock; resume is always an explicit server action. The
// remaining time is published from timer callbacks and tagged with the break
// it belongs to, so a value from an earlier break is never shown.
function useBreakRemaining(session) {
    const [clock, setClock] = useState(null);
    useEffect(() => {
        if (session?.state !== 'BREAK') return undefined;
        const id = session.interruptedAt ?? '';
        const started = Date.parse(session.interruptedAt ?? '');
        const serverNow = Date.parse(session.serverNow ?? '');
        const duration = Number(session.breakPlannedMinutes) * 60000;
        const valid = Number.isFinite(started) && Number.isFinite(serverNow) && duration > 0;
        const receivedAt = Date.now();
        const tick = () => setClock({ id, ms: valid ? Math.max(0, duration - Math.max(0, serverNow - started) - (Date.now() - receivedAt)) : null });
        const first = window.setTimeout(tick, 0);
        const timer = valid ? window.setInterval(tick, 1000) : null;
        return () => { window.clearTimeout(first); if (timer) window.clearInterval(timer); };
    }, [session]);
    return session?.state === 'BREAK' && clock?.id === (session.interruptedAt ?? '') ? clock.ms : null;
}

// The server is authoritative; timer logic lives in useFocusSession. The
// companion's room is the stage: the clock and the controls sit on a small
// card inside it, never baked into the artwork.
export default function FocusPanel({ courses, goals, focus, reading = false, planItem = null, onPlanItemUsed, companion = null, materialsOpen = false, onToggleMaterials }) {
    const { session, loading, busy, focusMs, plannedMs, finished, adopt, run, act } = focus;
    const [form, setForm] = useState({ plannedMinutes: 25, courseOfferingId: '', goalId: '' });
    const [breakMinutes, setBreakMinutes] = useState(5);
    const breakRemaining = useBreakRemaining(session);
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
    const name = companion?.name ?? 'Your companion';

    // Scene layers: the student's room, an independent desk, and the companion
    // in its live appearance. While focusing, the companion naps beside the
    // desk (the room renderer's sleeping art for the same coat); otherwise it
    // sits with its equipped clothing.
    const coat = SLEEP_COATS.includes(companion?.appearance?.coat) ? companion.appearance.coat : 'ginger';
    const pet = companion && (session?.state === 'ACTIVE'
        ? <img className="mochi-desk-scene__pet" data-asleep="true" alt={`${name} resting beside you`} src={`/mochi-world/illustrated/cat-sleep-${coat}.png`} />
        : <CatPreview className="mochi-desk-scene__pet" appearance={companion.appearance} equipped={companion.equipped} state="sit" size={192} label={`${name}, keeping you company`} />);

    const stateLabel = session ? (finished ? 'Time is up' : STATE_LABEL[session.state]) : 'Ready when you are';
    const clock = session
        ? { top: session.courseCode || 'General study', time: formatClock(Math.max(0, plannedMs - focusMs)), bottom: `of ${session.plannedMinutes} min` }
        : { top: 'Study together', time: `${String(Math.max(0, Number(form.plannedMinutes) || 0)).padStart(2, '0')}:00`, bottom: 'minutes planned' };

    const controls = session ? (
        <div className="mochi-desk-card__controls">
            <div className="mochi-desk-progress">
                <div className="mochi-progress" role="progressbar" aria-label="Focus progress"
                    aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((focusMs / plannedMs) * 100)}>
                    <span style={{ width: `${Math.min(100, (focusMs / plannedMs) * 100)}%` }} />
                </div>
                <p className="mochi-focus-elapsed">{formatClock(focusMs)} focused · pauses and breaks excluded</p>
            </div>
            {session.state === 'BREAK' && <div className="mochi-break-clock"><span>{breakRemaining === null ? `Break planned: ${session.breakPlannedMinutes} min` : breakRemaining === 0 ? 'Break time is up' : `Break remaining · ${formatClock(breakRemaining)}`}</span><small>Resume when ready. Break time is not counted.</small></div>}
            <div className="mochi-desk-actions">
                {finished && <Button disabled={busy} onClick={() => act('complete')}>Complete session</Button>}
                {session.state !== 'ACTIVE'
                    ? <Button disabled={busy} onClick={() => act('resume')}>Resume</Button>
                    : !finished && <Button variant="outline" disabled={busy} onClick={() => act('pause')}>Pause</Button>}
                {session.state === 'ACTIVE' && !finished && <div className="mochi-desk-break">
                    <label>
                        <span className="sr-only">Break length in minutes</span>
                        <select className="mochi-desk-select" value={breakMinutes} onChange={e => setBreakMinutes(Number(e.target.value))}>
                            {[5, 10, 15, 30].map(m => <option key={m} value={m}>{m} min</option>)}
                        </select>
                    </label>
                    <Button variant="outline" disabled={busy} onClick={() => act('break', { breakMinutes })}>Take a break</Button>
                </div>}
                {!finished && <Button variant="ghost" className="mochi-desk-end" disabled={busy} onClick={() => { if (window.confirm('End this focus session early?')) act('end'); }}>End early</Button>}
            </div>
        </div>
    ) : (
        <form className="mochi-desk-card__controls" onSubmit={start}>
            {planItem && (
                <p className="mochi-desk-card__plan" role="status">
                    From your plan: {planItem.date}{planItem.courseCode ? ` · ${planItem.courseCode}` : ''}.{' '}
                    <Button type="button" size="sm" variant="ghost" onClick={() => onPlanItemUsed?.()}>Clear</Button>
                </p>
            )}
            <div className="mochi-desk-setup">
                <label className="mochi-desk-field mochi-desk-field--minutes">
                    Minutes
                    <Input type="number" min={5} max={180} required value={form.plannedMinutes}
                        onChange={e => setForm({ ...form, plannedMinutes: e.target.value })} />
                </label>
                <label className="mochi-desk-field">
                    Goal (optional)
                    <select className="mochi-desk-select" value={form.goalId}
                        onChange={e => setForm({ ...form, goalId: e.target.value, courseOfferingId: '' })}>
                        <option value="">No goal</option>
                        {goals.map(g => <option key={g.id} value={g.id}>{g.title}</option>)}
                    </select>
                </label>
                <label className="mochi-desk-field">
                    Course (optional)
                    <select className="mochi-desk-select" disabled={Boolean(selectedGoal?.courseOfferingId)}
                        value={selectedGoal?.courseOfferingId ?? form.courseOfferingId}
                        onChange={e => setForm({ ...form, courseOfferingId: e.target.value })}>
                        <option value="">General study</option>
                        {courses.map(c => <option key={c.courseOfferingId} value={c.courseOfferingId}>{c.code} · {c.name}</option>)}
                    </select>
                </label>
                <Button type="submit" size="lg" disabled={busy}><Timer /> Start focus</Button>
            </div>
        </form>
    );

    return (
        <Panel ref={cardRef} className={`mochi-focus-panel mochi-desk-focus${reading && session ? ' mochi-focus-panel--reading' : ''}`} title="Focus session" icon={Timer}
            subtitle="A little time for you and your companion.">
            {loading ? <MochiSkeleton variant="lines" label="Loading your focus session" /> : (
                <div className="mochi-desk-stage" data-state={session ? (finished ? 'FINISHED' : session.state) : 'READY'}>
                    <div className="mochi-desk-scene">
                        <img className="mochi-desk-scene__desk" src="/mochi-world/illustrated/painted-furniture-desk-study.png" alt="" draggable={false} />
                        {pet}
                    </div>
                    <div className="mochi-desk-card">
                        <div className="mochi-desk-clock">
                            <span className="mochi-desk-clock__state" data-state={session ? (finished ? 'FINISHED' : session.state) : 'READY'}>{stateLabel}</span>
                            <strong className="mochi-desk-clock__time" aria-live="off">{clock.time}</strong>
                            <span>{clock.top} · {clock.bottom}</span>
                        </div>
                        {controls}
                        <div className="mochi-desk-card__footer">
                            {onToggleMaterials && <Button type="button" variant="outline" className="mochi-study-material-toggle" aria-expanded={materialsOpen} onClick={onToggleMaterials}>
                                <BookOpen /> {materialsOpen ? 'Close study materials' : 'Open study materials'}
                            </Button>}
                            {next && <p className="mochi-focus-reward"><span>Next discovery · <strong>{next.name}</strong></span><span>{next.pointsToGo} study points to go</span></p>}
                            <details className="mochi-focus-help"><summary>About focus time</summary><p className="mochi-muted">The timer keeps running across refreshes and devices. Recorded time reflects the timer, not proof of studying. Pauses and breaks are excluded.</p></details>
                        </div>
                    </div>
                </div>
            )}
        </Panel>
    );
}
