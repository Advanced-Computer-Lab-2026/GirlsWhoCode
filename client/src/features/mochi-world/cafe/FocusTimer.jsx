import { useState } from 'react';
import { Button } from '../../../components/ui/button.jsx';
import { formatClock, STATE_LABEL } from '../useFocusSession.js';

// Compact controls for the student's open focus session (shared or personal).
// The session itself is the ordinary planner session: one timer everywhere.
export default function FocusTimer({ focus }) {
    const { session, busy, focusMs, plannedMs, finished, act } = focus;
    const [breakMinutes, setBreakMinutes] = useState(5);
    if (!session) return null;
    const percent = plannedMs ? Math.round((focusMs / plannedMs) * 100) : 0;
    return (
        <div className="space-y-2">
            <div className="flex items-baseline justify-between gap-2">
                <span className="text-3xl font-semibold tabular-nums" aria-live="off">{formatClock(focusMs)}</span>
                <span className="text-xs text-muted-foreground">
                    {session.sharedSessionId ? 'Shared · ' : ''}{STATE_LABEL[session.state]} · {session.plannedMinutes} min
                </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="Focus progress"
                aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
                <div className="h-full bg-primary transition-[width]" style={{ width: `${percent}%` }} />
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
                {session.state === 'ACTIVE' && !finished && <>
                    <Button size="sm" variant="outline" disabled={busy} onClick={() => act('pause')}>Pause</Button>
                    <label className="flex items-center">
                        <span className="sr-only">Break length in minutes</span>
                        <select className="h-7 rounded-lg border bg-background px-1.5 text-sm" value={breakMinutes}
                            onChange={e => setBreakMinutes(Number(e.target.value))}>
                            {[5, 10, 15, 30].map(m => <option key={m} value={m}>{m} min</option>)}
                        </select>
                    </label>
                    <Button size="sm" variant="outline" disabled={busy} onClick={() => act('break', { breakMinutes })}>Break</Button>
                </>}
                {session.state !== 'ACTIVE' && <Button size="sm" disabled={busy} onClick={() => act('resume')}>Resume</Button>}
                {finished
                    ? <Button size="sm" disabled={busy} onClick={() => act('complete')}>Complete</Button>
                    : <Button size="sm" variant="ghost" disabled={busy} onClick={() => act('end')}>End early</Button>}
            </div>
        </div>
    );
}

export function TimerChip({ focus }) {
    if (!focus.session) return null;
    return (
        <span className="inline-flex items-center gap-1.5 rounded-full border bg-card/90 px-2.5 py-1 text-sm font-medium tabular-nums shadow-sm">
            <span className={`size-2 rounded-full ${focus.session.state === 'ACTIVE' ? 'bg-primary' : 'bg-muted-foreground'}`} aria-hidden="true" />
            {formatClock(focus.focusMs)}
            <span className="sr-only">{STATE_LABEL[focus.session.state]}</span>
        </span>
    );
}
