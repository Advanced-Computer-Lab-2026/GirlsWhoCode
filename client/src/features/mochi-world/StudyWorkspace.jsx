import { useLayoutEffect, useRef, useState } from 'react';
import { BookOpen, CalendarDays, Timer } from 'lucide-react';
import FocusPanel from './FocusPanel.jsx';
import PlannerPanel from './PlannerPanel.jsx';
import GoalsPanel from './GoalsPanel.jsx';
import StudyWithMaterialPanel from './library/StudyWithMaterialPanel.jsx';
import { useFocusSession, formatClock } from './useFocusSession.js';

export default function StudyWorkspace({ courses, coursesNotice, goals, refreshKey, onChanged, planItem, onPlanItemUsed, onStartFromPlan, onOpenLibrary }) {
    const focus = useFocusSession({ onSessionClosed: onChanged });
    const [view, setView] = useState(null);
    const [materials, setMaterials] = useState(false);
    const workspaceRef = useRef(null);
    const notebookRef = useRef(null);
    const mode = view ?? (focus.session ? 'focus' : 'plan');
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
    }, [mode, Boolean(focus.session)]);
    const selectPlan = item => { onStartFromPlan(item); setView('focus'); };
    return <div className="mochi-study-workspace" data-view={mode}>
        <header className="mochi-study-switch">
            <div><p className="mochi-journal-kicker">Your winter study desk</p><h2>{mode === 'focus' ? 'A quiet moment with Mochi' : 'Your study notebook'}</h2></div>
            <div className="mochi-study-switch__actions" aria-label="Study workspace view">
                <button type="button" aria-pressed={mode === 'plan'} onClick={() => setView('plan')}><CalendarDays /> Plan my study</button>
                <button type="button" aria-pressed={mode === 'focus'} onClick={() => {setView('focus');setMaterials(false);}}><Timer /> {mode === 'focus' ? 'Focus room' : focus.session ? 'Return to focus' : 'Study with Mochi'}</button>
            </div>
        </header>
        {focus.session && mode === 'plan' && <button type="button" className="mochi-study-running" onClick={() => setView('focus')}><Timer /> {focus.session.state === 'ACTIVE' ? 'Focus session running' : 'Focus session open'} · {formatClock(Math.max(0, focus.plannedMs - focus.focusMs))} remaining · Return to focus</button>}
        <div ref={workspaceRef} hidden={mode !== 'focus'} className="mochi-study-focus-workspace" data-materials={materials} data-session={Boolean(focus.session)}>
            <div className="mochi-study-focus-main">
                <FocusPanel courses={courses} goals={goals} focus={focus} reading={materials} planItem={planItem} onPlanItemUsed={onPlanItemUsed} />
                <button type="button" className="mochi-study-material-toggle" aria-expanded={materials} onClick={() => setMaterials(v => !v)}><BookOpen /> {materials ? 'Close study materials' : 'Open study materials'}</button>
            </div>
            <div hidden={!materials} className="mochi-study-material-drawer"><StudyWithMaterialPanel onOpenLibrary={onOpenLibrary} onClose={() => setMaterials(false)} /></div>
        </div>
        {mode === 'plan' && <div ref={notebookRef} className="mochi-study-notebook mochi-plan-notebook-v10">
            <PlannerPanel refreshKey={refreshKey} courses={courses} onStartFromPlan={focus.session || focus.loading ? undefined : selectPlan} />
            <GoalsPanel goals={goals} courses={courses} coursesNotice={coursesNotice} onChanged={onChanged} />
        </div>}
    </div>;
}
