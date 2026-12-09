import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '../../components/ui/button.jsx';
import { errorMessage, mochiWorldApi } from '../../api/mochiWorld.js';
import CompanionPanel from './CompanionPanel.jsx';
import FocusPanel from './FocusPanel.jsx';
import GoalsPanel from './GoalsPanel.jsx';
import PlannerPanel from './PlannerPanel.jsx';
import StatsPanel from './StatsPanel.jsx';
import LibraryPanel from './library/LibraryPanel.jsx';
import StudyWithMaterialPanel from './library/StudyWithMaterialPanel.jsx';
import RoomPanel from './room/RoomPanel.jsx';
import RewardsPanel from './RewardsPanel.jsx';
import RelaxationPanel from './relax/RelaxationPanel.jsx';

// The cafe (and socket.io-client) loads only when its tab is opened.
const CafeScreen = lazy(() => import('./cafe/CafeScreen.jsx'));
const TABS = [['home', 'Home'], ['planner', 'Study planner'], ['cafe', 'Study cafe'], ['library', 'Learning library'],
    ['relax', 'Relaxation'], ['progress', 'My progress']];

// Mochi's World: provisional, functional UI; final visual design is handled separately.
export default function MochiWorldPage() {
    const [tab, setTab] = useState('home');
    const [courses, setCourses] = useState({ courses: [], notice: null });
    const [goals, setGoals] = useState([]);
    const [refreshKey, setRefreshKey] = useState(0);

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

    // Any change to goals or sessions refreshes goals, planner and statistics.
    const changed = useCallback(() => setRefreshKey(k => k + 1), []);

    return (
        <div className="mx-auto w-full max-w-6xl space-y-6 p-4 sm:p-6">
            <header className="space-y-1">
                <h1 className="text-2xl font-semibold">Mochi&apos;s World</h1>
                <p className="text-sm text-muted-foreground">Look after your companion, plan and focus, study together, and relax. Only you can see your study records.</p>
            </header>
            <div className="flex flex-wrap gap-2" role="tablist" aria-label="Mochi's World sections">
                {TABS.map(([id, text]) => (
                    <Button key={id} role="tab" aria-selected={tab === id} variant={tab === id ? 'default' : 'outline'}
                        onClick={() => setTab(id)}>{text}</Button>
                ))}
            </div>
            {tab === 'home' && <>
                <CompanionPanel refreshKey={refreshKey} onRewardsClaimed={changed} />
                <RoomPanel refreshKey={refreshKey} />
            </>}
            {tab === 'planner' && <>
                <FocusPanel courses={courses.courses} goals={goals} onSessionClosed={changed} />
                <StudyWithMaterialPanel onOpenLibrary={() => setTab('library')} />
                <GoalsPanel goals={goals} courses={courses.courses} coursesNotice={courses.notice} onChanged={changed} />
                <PlannerPanel refreshKey={refreshKey} />
            </>}
            {tab === 'library' && <LibraryPanel courses={courses.courses} />}
            {tab === 'cafe' && (
                <Suspense fallback={<p className="text-sm text-muted-foreground">Loading the cafe…</p>}>
                    <CafeScreen courses={courses.courses} />
                </Suspense>
            )}
            {tab === 'relax' && <RelaxationPanel onOpenPlanner={() => setTab('planner')} />}
            {tab === 'progress' && <>
                <StatsPanel refreshKey={refreshKey} />
                <RewardsPanel refreshKey={refreshKey} />
            </>}
        </div>
    );
}
