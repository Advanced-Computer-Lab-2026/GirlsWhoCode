import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { BookOpen, Coffee, Gamepad2, House, NotebookPen, PawPrint, Trophy } from 'lucide-react';
import { errorMessage, mochiWorldApi } from '../../api/mochiWorld.js';
import StudyJournal from './StudyJournal.jsx';
import LibraryPanel from './library/LibraryPanel.jsx';
import HomeScreen from './home/HomeScreen.jsx';
import RelaxationPanel from './relax/RelaxationPanel.jsx';
import StudyWorkspace from './StudyWorkspace.jsx';
import MochiSkeleton from './MochiSkeleton.jsx';
import './mochi-world.css';
import './mochi-nav.css';
import './mochi-destinations.css';

// The cafe (and socket.io-client) loads only when its tab is opened.
const CafeScreen = lazy(() => import('./cafe/CafeScreen.jsx'));
// [id, section name (accessible label), short navigation label, icon], in navigation order.
const TABS = [['home', 'Home', 'My room', House], ['planner', 'Study planner', 'Study desk', NotebookPen], ['library', 'Learning library', 'Library', BookOpen],
    ['cafe', 'Study cafe', 'Café', Coffee], ['relax', 'Relaxation', 'Play', Gamepad2], ['progress', 'My progress', 'Keepsakes', Trophy]];

// Mochi's World: one seasonal workspace header and section navigation shared
// by all six sections, inside the application's own shell.
export default function MochiWorldPage() {
    // ?view=cafe (etc.) opens a section directly, e.g. from the student Home page.
    const [tab, setTab] = useState(() => { const view = new URLSearchParams(window.location.search).get('view'); return TABS.some(([id]) => id === view) ? view : 'home'; });
    const sectionRef = useRef(null);
    const dirtyRoom = useRef(false);
    const setRoomDirty = useCallback(value => { dirtyRoom.current = value; }, []);
    const navigate = useCallback(id => {
        if (dirtyRoom.current && id !== 'home' && !window.confirm('Leave the room and discard unsaved furniture changes?')) return;
        setTab(id);
    }, []);
    const [courses, setCourses] = useState({ courses: [], notice: null });
    const [goals, setGoals] = useState([]);
    const [refreshKey, setRefreshKey] = useState(0);
    const [planItem, setPlanItem] = useState(null);

    useEffect(() => {
        mochiWorldApi.courses().then(result => setCourses({ courses: result.courses, notice: result.notice ?? null }),
            error => toast.error(errorMessage(error, 'Could not load your registered courses.')));
    }, []);

    useEffect(() => {
        let live = true;
        mochiWorldApi.goals().then(rows => { if (live) setGoals(rows); },
            error => toast.error(errorMessage(error, 'Could not load your study goals.')));
        return () => { live = false; };
    }, [refreshKey]);

    // Mochi's World has its own cat: hide the site's floating companion and its
    // speech bubbles while this page is open (their behaviour elsewhere is unchanged).
    useEffect(() => {
        document.body.dataset.mochiWorld = 'open';
        return () => { delete document.body.dataset.mochiWorld; };
    }, []);

    // Any change to goals or sessions refreshes goals, planner and statistics.
    const changed = useCallback(() => setRefreshKey(k => k + 1), []);

    const current = TABS.find(([id]) => id === tab);
    useEffect(() => { sectionRef.current?.focus({preventScroll:true}); }, [tab]);

    return (
        <div className="mochi-world" data-section={tab}>
            <header className="mochi-header">
                <div className="mochi-banner">
                    <span className="mochi-banner__mark" aria-hidden="true"><PawPrint className="size-5" /></span>
                    <div>
                        <p className="mochi-banner__eyebrow">The Winter Study Club</p>
                        <h1 className="mochi-banner__title">Mochi&apos;s World</h1>
                    </div>
                </div>
                <nav className="mochi-destinations" aria-label="Mochi's World">
                    {TABS.map(([id, name, label, Icon]) => (
                        <button key={id} type="button" aria-current={tab === id ? 'page' : undefined} title={name} onClick={() => { if (id !== tab) navigate(id); }}>
                            <Icon aria-hidden="true" /><span>{label}</span>
                        </button>
                    ))}
                </nav>
            </header>
            <section key={tab} id="mochi-section" ref={sectionRef} tabIndex={-1} aria-label={current[1]} className="mochi-content grid min-w-0 gap-4">
                {tab === 'home' && <HomeScreen refreshKey={refreshKey} onRewardsClaimed={changed} goals={goals} onNavigate={navigate} onBuildDirtyChange={setRoomDirty} />}
                {tab === 'planner' && <StudyWorkspace courses={courses.courses} coursesNotice={courses.notice} goals={goals} refreshKey={refreshKey} onChanged={changed} planItem={planItem} onPlanItemUsed={() => setPlanItem(null)} onStartFromPlan={setPlanItem} onOpenLibrary={() => navigate('library')} />}
                {tab === 'library' && <LibraryPanel courses={courses.courses} />}
                {tab === 'cafe' && (
                    <Suspense fallback={<MochiSkeleton variant="scene" label="Loading the study café" />}>
                        <CafeScreen courses={courses.courses} />
                    </Suspense>
                )}
                {tab === 'relax' && <RelaxationPanel onOpenPlanner={() => setTab('planner')} />}
                {tab === 'progress' && (
                    <StudyJournal refreshKey={refreshKey} onStudy={() => navigate('planner')} onNavigate={navigate} />
                )}
            </section>
        </div>
    );
}
