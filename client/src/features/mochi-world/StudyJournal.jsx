import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { BookOpen, History, Gift } from 'lucide-react';
import { errorMessage, mochiWorldApi } from '../../api/mochiWorld.js';
import StatsPanel from './StatsPanel.jsx';
import RewardsPanel from './RewardsPanel.jsx';
import KeepsakeCabinet from './KeepsakeCabinet.jsx';
import DestinationTitle, { ViewSwitch } from './DestinationTitle.jsx';
import { mochiLoaders, rememberMochi, useMochiIdentity, useMochiResource } from './mochiData.js';

const NONE = [];
const pages = [['week', 'Study week', BookOpen], ['history', 'History', History], ['collection', 'Collection', Gift]];

// Keepsakes: the study week, the full session history and the collection.
// The companion and room are kept between visits (shared with the room and the
// study desk) and shown at once. Rewards are still claimed on every visit: when
// something new is granted, the cached copies are marked out of date and
// refetched quietly, and the real list of new unlocks marks them in the cabinet.
export default function StudyJournal({ onRewardsClaimed, onStudy, onNavigate }) {
    const identity = useMochiIdentity();
    const [page, setPage] = useState('week');
    const companion = useMochiResource('companion', mochiLoaders.companion(mochiWorldApi));
    const room = useMochiResource('room', mochiLoaders.room(mochiWorldApi));
    const [fresh, setFresh] = useState(NONE);
    useEffect(() => {
        let live = true;
        mochiWorldApi.claimRewards().then(claim => {
            if (!live || !claim) return;
            setFresh(claim.newlyUnlocked ?? NONE);
            if (claim.granted > 0 || claim.newlyUnlocked?.length || claim.foodGained?.length) onRewardsClaimed?.();
        }, () => {});
        return () => { live = false; };
    }, [onRewardsClaimed]);
    const failure = companion.error ?? room.error;
    useEffect(() => { if (failure) toast.error(errorMessage(failure, 'Could not load your rewards.')); }, [failure]);
    const rewards = companion.value && room.value ? { companion: companion.value, room: room.value, fresh }
        : failure ? { error: errorMessage(failure, 'Could not load your rewards.') } : null;
    const retry = () => { companion.reload(); room.reload(); };
    // The cabinet saves the companion (what it wears) and passes back the server's copy.
    const changeRewards = next => rememberMochi(identity, 'companion', next.companion);

    return (
        <section className="mochi-keepsakes" aria-label="Personal study journal" data-page={page}>
            <DestinationTitle title="Little things add up." subtitle="Your study achievements and discoveries.">
                <ViewSwitch label="Journal pages" options={pages} value={page} onChange={setPage} />
            </DestinationTitle>
            {page === 'week' && <div className="mochi-keepsakes__week">
                <StatsPanel view="week" />
                <RewardsPanel data={rewards} onStudy={onStudy} onCollection={() => setPage('collection')} onRetry={retry} />
            </div>}
            {page === 'history' && <StatsPanel view="history" />}
            {page === 'collection' && <KeepsakeCabinet data={rewards} onChange={changeRewards} onNavigate={onNavigate} onRetry={retry} />}
        </section>
    );
}
