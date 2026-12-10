import { Check, ChevronDown, Lock } from 'lucide-react';
import { assetSrc } from './cafe/assets.js';
import CatPreview from './home/CatPreview.jsx';

const label = value => value.replace(/-/g, ' ').replace(/^\w/, c => c.toUpperCase());


// Every reward the student owns or can unlock, using the real inventory and
// artwork. Read-only: owning, equipping and feeding happen elsewhere.
function rewardGroups(companion, room) {
    const toGo = pointsRequired => `${Math.max(0, pointsRequired - companion.points)} pts to go`;
    return [
        ['Clothing', companion.inventory.map(item => ({
            id: item.id, name: item.name, owned: item.unlocked, note: item.unlocked ? (companion.equipped[item.slot] === item.id ? 'Wearing' : label(item.slot)) : toGo(item.pointsRequired),
            art: <img className="mochi-accessory-icon" src={`/mochi-world/illustrated/reward-${item.id}.png`} alt="" draggable={false} />,
        }))],
        ['Coats and eyes', companion.skins.map(skin => ({
            id: `${skin.trait}:${skin.value}`, name: `${label(skin.value)} ${skin.trait === 'eyes' ? 'eyes' : 'coat'}`, owned: skin.unlocked,
            note: skin.unlocked ? (companion.appearance[skin.trait] === skin.value ? 'Wearing' : 'Owned') : toGo(skin.pointsRequired),
            art: <CatPreview appearance={{ ...companion.appearance, [skin.trait]: skin.value }} facing={skin.trait === 'eyes' ? 'down' : 'right'}
                state={skin.trait === 'eyes' ? 'sit' : 'idle'} crop={skin.trait === 'eyes' ? 'face' : 'full'} size={48} />,
        }))],
        ['Furniture', room.furniture.map(item => ({
            id: item.id, name: item.name, owned: item.owned, note: item.owned ? (item.placed ? 'In your room' : 'Owned') : toGo(item.pointsRequired),
            art: <img src={assetSrc(`furniture-${item.id}`)} alt="" width={44} height={44} draggable={false} />,
        }))],
        ['Food', companion.food.map(item => ({
            id: item.id, name: item.name, owned: item.unlocked, note: item.unlocked ? `× ${item.quantity}` : toGo(item.pointsRequired),
            art: <img src={assetSrc(`food-${item.id}`)} alt="" width={40} height={40} draggable={false} />,
        }))],
    ];
}

export default function RewardCollection({ companion, room, compact = false }) {
    return (
        <div className="grid gap-4">
            {rewardGroups(companion, room).map(([title, items], index) => {
                const owned = items.filter(i => i.owned).length;
                return (
                    <details key={title} className="mochi-collection-group" aria-label={title} open={!compact || index === 0}>
                        <summary className="mochi-collection-group__heading">
                            <span className="mochi-section__title">{title}</span>
                            <span className="mochi-muted">{owned} of {items.length}</span>
                            <ChevronDown aria-hidden="true" />
                        </summary>
                        <ul className={`mochi-tiles ${compact ? 'mochi-tiles--compact' : ''}`}>
                            {items.map(item => (
                                <li key={item.id} className="mochi-tile" data-state={item.owned ? undefined : 'locked'}
                                    aria-label={`${item.name}, ${item.owned ? 'owned' : `locked, ${item.note}`}`}>
                                    {item.owned && <span className="mochi-tile__badge" aria-hidden="true"><Check /></span>}
                                    <span className="mochi-tile__art">{item.art}</span>
                                    <span className="mochi-tile__name">{item.name}</span>
                                    <span className="mochi-tile__meta">{!item.owned && <Lock aria-hidden="true" />}{item.note}</span>
                                </li>
                            ))}
                        </ul>
                    </details>
                );
            })}
        </div>
    );
}
