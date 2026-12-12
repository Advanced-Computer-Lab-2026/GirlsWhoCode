import { useLayoutEffect, useRef, useState } from 'react';
import { CalendarDays, Timer } from 'lucide-react';
import FocusPanel from './FocusPanel.jsx';
import PlannerPanel from './PlannerPanel.jsx';
import GoalsPanel from './GoalsPanel.jsx';
import StudyWithMaterialPanel from './library/StudyWithMaterialPanel.jsx';
import { useFocusSession, formatClock } from './useFocusSession.js';
import DestinationTitle, { ViewSwitch } from './DestinationTitle.jsx';
import { mochiWorldApi } from '../../api/mochiWorld.js';
import MochiSkeleton from './MochiSkeleton.jsx';
import { mochiLoaders, useMochiResource } from './mochiData.js';

export default function StudyWorkspace({ courses, coursesNotice, goals, onChanged, planItem, onPlanItemUsed, onStartFromPlan, onOpenLibrary }) {
    const focus = useFocusSession({ onSessionClosed: onChanged });
    const [view, setView] = useState(null);
    const [materials, setMaterials] = useState(false);
    // The student's companion (read-only here) appears in the focus room and in goal feedback.
    const companion = useMochiResource('companion', mochiLoaders.companion(mochiWorldApi)).value ?? null;
    const workspaceRef = useRef(null);
    const notebookRef = useRef(null);
    const hasSession = Boolean(focus.session);
    // Until the server has said whether a session is open, neither view is
    // guessed: the desk shows its placeholder instead of flipping Plan to Focus.
    const mode = view ?? (focus.loading ? null : hasSession ? 'focus' : 'plan');
    const [arrives] = useState(() => focus.loading);
    const arrival = arrives ? ' mochi-arrive' : '';
    useLayoutEffect(() => {
        if (mode !== 'focus' || !materials) return undefined;
        const el = workspaceRef.current;
        if (!el) return undefined;
        const measure = () => {
            const top = Math.max(0, el.getBoundingClientRect().top);
            el.style.setProperty('--mochi-reading-height', `${Math.max(340, Math.floor(window.innerHeight - top - 20))}px`);
        };
        measure();
        window.addEventListener('resize', measure);
        return () => window.removeEventListener('resize', measure);
    }, [mode, materials]);
    useLayoutEffect(() => {
        if (mode !== 'plan') return undefined;
        const el = notebookRef.current;
        if (!el) return undefined;
        const measure = () => el.style.setProperty('--mochi-plan-height', `${Math.max(320, window.innerHeight - Math.max(0,el.getBoundingClientRect().top) - 20)}px`);
        measure(); window.addEventListener('resize',measure);
        return () => window.removeEventListener('resize',measure);
    }, [mode, hasSession]);
    const selectPlan = item => { onStartFromPlan(item); setView('focus'); };
    return <div className="mochi-study-workspace" data-view={mode ?? 'loading'}>
        <DestinationTitle title={mode === 'focus' ? 'A quiet moment with Mochi' : 'Your study desk'} subtitle="Plan your time, then settle in.">
            <ViewSwitch label="Study workspace view" value={mode} options={[['plan', 'Plan', CalendarDays], ['focus', focus.session && mode === 'plan' ? 'Return to focus' : 'Focus', Timer]]}
                onChange={id => { if (id === 'focus') setMaterials(false); setView(id); }} />
        </DestinationTitle>
        {focus.session && mode === 'plan' && <button type="button" className="mochi-study-running" onClick={() => setView('focus')}><Timer /> {focus.session.state === 'ACTIVE' ? 'Focus session running' : 'Focus session open'} · {formatClock(Math.max(0, focus.plannedMs - focus.focusMs))} remaining · Return to focus</button>}
        {mode === null && <MochiSkeleton variant="desk" label="Opening your study desk" />}
        <div ref={workspaceRef} hidden={mode !== 'focus'} className={`mochi-study-focus-workspace${arrival}`} data-materials={materials} data-session={Boolean(focus.session)}>
            <div className="mochi-study-focus-main">
                <FocusPanel courses={courses} goals={goals} focus={focus} reading={materials} planItem={planItem} onPlanItemUsed={onPlanItemUsed} companion={companion}
                    materialsOpen={materials} onToggleMaterials={() => setMaterials(v => !v)} />
            </div>
            <div hidden={!materials} className="mochi-study-material-drawer"><StudyWithMaterialPanel onOpenLibrary={onOpenLibrary} onClose={() => setMaterials(false)} /></div>
        </div>
        {mode === 'plan' && <div ref={notebookRef} className={`mochi-desk-plan${arrival}`}>
            <PlannerPanel courses={courses} companion={companion} onStartFromPlan={focus.session || focus.loading ? undefined : selectPlan} />
            <GoalsPanel goals={goals} courses={courses} companion={companion} coursesNotice={coursesNotice} onChanged={onChanged} />
        </div>}
    </div>;
}
