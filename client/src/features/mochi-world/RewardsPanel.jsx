import { Trophy } from 'lucide-react';
import Panel from './Panel.jsx';
import { assetSrc } from './cafe/assets.js';
import { Button } from '../../components/ui/button.jsx';
import CatPreview from './home/CatPreview.jsx';
import MochiSkeleton from './MochiSkeleton.jsx';
import { itemLabel as label, keepsakeCategories } from './keepsakeCategories.jsx';

// Discoveries beside the study week: the companion at home as it looks now,
// how each part of the collection has grown, and the real next unlock (or the
// completed collection). Points come only from focus time; games never earn them.
export default function RewardsPanel({ data, onStudy, onCollection, onRetry }) {
    if (!data) return <Panel className="mochi-keepsakes-sheet" title="Your discoveries" icon={Trophy}><MochiSkeleton variant="lines" label="Loading your rewards" /></Panel>;
    if (data.error) return (
        <Panel className="mochi-keepsakes-sheet mochi-keepsakes-discoveries" title="Your discoveries" icon={Trophy}>
            <div className="mochi-empty mochi-keepsakes-error" role="alert"><p>{data.error}</p>{onRetry && <Button variant="outline" onClick={onRetry}>Try again</Button>}</div>
        </Panel>
    );
    const { companion, room } = data;
    const { next, unlocked, total } = companion.progress;
    const name = companion.name ?? 'Your companion';
    const span = next ? next.pointsRequired - next.fromPoints : 1;
    const done = next ? Math.min(span, Math.max(0, companion.points - next.fromPoints)) : 1;
    const groups = keepsakeCategories(companion, room);

    const reward = next ? [...room.furniture, ...companion.food, ...companion.inventory].find(i => i.name === next.name || i.id === next.id) : null;
    const image = reward ? assetSrc(`furniture-${reward.id}`) ?? assetSrc(`food-${reward.id}`) : null;
    const skin = next?.kind === 'skin' ? next.id.split(':') : null;
    const nextArt = image ? <img src={image} alt="" /> : reward?.slot ? <img src={`/mochi-world/illustrated/reward-${reward.id}.png`} alt="" />
        : skin && ['coat', 'eyes'].includes(skin[0]) ? <CatPreview appearance={{ ...companion.appearance, [skin[0]]: skin[1] }} size={88} crop={skin[0] === 'eyes' ? 'face' : 'full'} /> : null;
    return (
        <Panel className="mochi-keepsakes-sheet mochi-keepsakes-discoveries" title="Your discoveries" icon={Trophy}
            subtitle={`${companion.points} study points earned from focus time.`}>
            <div className="mochi-keepsakes-home" data-complete={!next}>
                <CatPreview className="mochi-keepsakes-home__cat" appearance={companion.appearance} equipped={companion.equipped} state="sit" size={176}
                    label={`${name} as they look now`} />
                <p className="mochi-keepsakes-home__count"><strong>{unlocked} / {total}</strong><span>{next ? 'discoveries' : 'Collection complete'}</span></p>
            </div>
            <ul className="mochi-keepsakes-groups" aria-label="Collection by category">
                {groups.map(g => {
                    const owned = g.items.filter(i => i.owned).length;
                    return (
                        <li key={g.id} data-complete={owned === g.items.length}>
                            <span>{g.title}</span><span className="tabular-nums">{owned} / {g.items.length}</span>
                            <span className="mochi-progress" aria-hidden="true"><span style={{ width: `${(owned / g.items.length) * 100}%` }} /></span>
                        </li>
                    );
                })}
            </ul>
            {next ? (
                <div className="mochi-keepsakes-next">
                    <span className="mochi-journal-kicker">Next discovery</span>
                    <div className="mochi-keepsakes-next__item">
                        {nextArt && <span className="mochi-keepsakes-next__art">{nextArt}</span>}
                        <span><strong>{label(next.name)}</strong><br /><span className="tabular-nums">{next.pointsToGo} study points to go · unlocks at {next.pointsRequired}</span></span>
                    </div>
                    <div className="mochi-progress" data-tone="gold" role="progressbar" aria-label="Progress to next unlock"
                        aria-valuemin={0} aria-valuemax={span} aria-valuenow={done}>
                        <span style={{ width: `${(done / span) * 100}%` }} />
                    </div>
                </div>
            ) : <p className="mochi-keepsakes-complete">Every item, coat and treat is unlocked. Your focus time furnished {name}’s whole room.</p>}
            <div className="mochi-keepsakes-actions">
                {next && onStudy && <Button variant="outline" onClick={onStudy}>Study towards it</Button>}
                <Button className="mochi-keepsakes-discoveries__open" onClick={onCollection}>Explore collection</Button>
            </div>
        </Panel>
    );
}
