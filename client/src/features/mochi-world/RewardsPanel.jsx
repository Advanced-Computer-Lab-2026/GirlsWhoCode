import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Trophy } from 'lucide-react';
import { errorMessage, mochiWorldApi } from '../../api/mochiWorld.js';
import Panel from './Panel.jsx';
import RewardCollection from './RewardCollection.jsx';
import { assetSrc } from './cafe/assets.js';
import { Button } from '../../components/ui/button.jsx';
import CatPreview from './home/CatPreview.jsx';
import MochiSkeleton from './MochiSkeleton.jsx';

const label = value => value.replace(/-/g, ' ').replace(/^\w/, c => c.toUpperCase());

// Owned and locked rewards across every category, with progress to the next
// unlock. Uses the real inventory; relaxation games never earn rewards.
export default function RewardsPanel({ refreshKey, onStudy, onCollection }) {
    const [data, setData] = useState(null);

    useEffect(() => {
        let live = true;
        mochiWorldApi.claimRewards().catch(() => {})
            .finally(() => Promise.all([mochiWorldApi.companion(), mochiWorldApi.room()]).then(([companion, room]) => {
                if (live) setData({ companion, room });
            }, error => toast.error(errorMessage(error, 'Could not load your rewards.'))));
        return () => { live = false; };
    }, [refreshKey]);

    if (!data) return <Panel title="Rewards and milestones" icon={Trophy}><MochiSkeleton variant="lines" label="Loading your rewards" /></Panel>;
    const { companion, room } = data;
    const { next, unlocked, total } = companion.progress;
    const span = next ? next.pointsRequired - next.fromPoints : 1;
    const done = next ? Math.min(span, Math.max(0, companion.points - next.fromPoints)) : 1;

    const reward = next ? [...room.furniture,...companion.food,...companion.inventory].find(i=>i.name===next.name||i.id===next.id) : null;
    const image = reward ? assetSrc(`furniture-${reward.id}`)??assetSrc(`food-${reward.id}`) : null;
    const skin = next?.kind === 'skin' ? next.id.split(':') : null;
    return (
        <Panel className="mochi-journal-rewards" title="Discoveries" icon={Trophy}
            subtitle={`${companion.points} study points · ${unlocked} of ${total} rewards unlocked. Relaxation games never earn rewards.`}>
            {next ? (
                <div className="mochi-journal-next grid gap-2">
                    <span className="mochi-journal-kicker">Next discovery</span>
                    {image?<img className="mochi-journal-art" src={image} alt="" />:reward?.slot?<img className="mochi-journal-art" src={`/mochi-world/illustrated/reward-${reward.id}.png`} alt=""/>:skin&&['coat','eyes'].includes(skin[0])?<CatPreview appearance={{...companion.appearance,[skin[0]]:skin[1]}} size={96}/>:null}
                    <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                        <span>Next unlock: <span className="font-semibold">{label(next.name)}</span> ({next.kind}) at {next.pointsRequired} points</span>
                        <span className="tabular-nums font-semibold">{next.pointsToGo} to go</span>
                    </div>
                    <div className="mochi-progress" data-tone="gold" role="progressbar" aria-label="Progress to next unlock"
                        aria-valuemin={0} aria-valuemax={span} aria-valuenow={done}>
                        <span style={{ width: `${(done / span) * 100}%` }} />
                    </div>
                    {onStudy&&<Button variant="outline" size="sm" onClick={onStudy}>Study towards this reward</Button>}
                </div>
            ) : <div className="mochi-journal-complete"><div className="mochi-journal-celebration"><img src="/mochi-world/illustrated/painted-furniture-bookshelf-tall.png" alt=""/><CatPreview appearance={companion.appearance} equipped={companion.equipped} size={132}/><img src="/mochi-world/illustrated/painted-furniture-plant-potted.png" alt=""/></div><span className="mochi-journal-stamp">{unlocked} / {total} discoveries</span><h3>Every discovery is yours.</h3><p>You have unlocked the entire current collection. Keep studying at your own pace.</p></div>}
            <div className="mochi-journal-collection"><RewardCollection companion={companion} room={room} compact /></div>
            <Button className="mochi-journal-open-collection" variant="outline" onClick={onCollection}>Explore your collection</Button>
        </Panel>
    );
}
