import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { BookOpen, History, Gift } from 'lucide-react';
import { errorMessage, mochiWorldApi } from '../../api/mochiWorld.js';
import StatsPanel from './StatsPanel.jsx';
import RewardsPanel from './RewardsPanel.jsx';
import KeepsakeCabinet from './KeepsakeCabinet.jsx';
import DestinationTitle, { ViewSwitch } from './DestinationTitle.jsx';

const pages = [['week', 'Study week', BookOpen], ['history', 'History', History], ['collection', 'Collection', Gift]];

// Keepsakes: the study week, the full session history and the collection.
// Rewards are claimed and loaded once here and shared by the discoveries card
// and the collection cabinet.
export default function StudyJournal({ refreshKey, onStudy, onNavigate }) {
    const [page, setPage] = useState('week');
    const [rewards, setRewards] = useState(null);
    const [attempt, setAttempt] = useState(0);
    // Claiming first means anything earned since the last visit is unlocked
    // now; its real list of new unlocks is kept to mark them in the cabinet.
    useEffect(() => {
        let live = true;
        mochiWorldApi.claimRewards().catch(() => null).then(claim =>
            Promise.all([mochiWorldApi.companion(), mochiWorldApi.room()]).then(([companion, room]) => {
                if (live) setRewards({ companion, room, fresh: claim?.newlyUnlocked ?? [] });
            }, error => {
                const message = errorMessage(error, 'Could not load your rewards.');
                if (live) setRewards({ error: message });
                toast.error(message);
            }));
        return () => { live = false; };
    }, [refreshKey, attempt]);
    const retry = () => { setRewards(null); setAttempt(a => a + 1); };

    return (
        <section className="mochi-keepsakes" aria-label="Personal study journal" data-page={page}>
            <DestinationTitle title="Little things add up." subtitle="Your study achievements and discoveries.">
                <ViewSwitch label="Journal pages" options={pages} value={page} onChange={setPage} />
            </DestinationTitle>
            {page === 'week' && <div className="mochi-keepsakes__week">
                <StatsPanel refreshKey={refreshKey} view="week" />
                <RewardsPanel data={rewards} onStudy={onStudy} onCollection={() => setPage('collection')} onRetry={retry} />
            </div>}
            {page === 'history' && <StatsPanel refreshKey={refreshKey} view="history" />}
            {page === 'collection' && <KeepsakeCabinet data={rewards} onChange={setRewards} onNavigate={onNavigate} onRetry={retry} />}
        </section>
    );
}
