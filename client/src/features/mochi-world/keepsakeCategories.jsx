import { assetSrc } from './cafe/assets.js';
import CatPreview from './home/CatPreview.jsx';

export const itemLabel = value => value.replace(/-/g, ' ').replace(/^\w/, c => c.toUpperCase());
const label = itemLabel;
const SLOT_FACING = { back: 'up' };

// Every catalogue item from the live inventory, grouped as in the room:
// clothing, coats and eyes, furniture and food. Wearing and coat changes use
// the same companion update as the room; placing furniture and feeding stay
// in the room itself. Shared by the collection cabinet and the discoveries card.
export function keepsakeCategories(companion, room) {
    const requirement = (unlocked, points) => (unlocked
        ? (points > 0 ? `Unlocked at ${points} study points` : 'Available from the start')
        : `Unlocks at ${points} study points · ${Math.max(0, points - companion.points)} to go`);
    return [
        { id: 'clothing', title: 'Clothing', items: companion.inventory.map(item => {
            const wearing = companion.equipped[item.slot] === item.id;
            return {
                id: item.id, name: item.name, owned: item.unlocked, state: !item.unlocked ? 'Locked' : wearing ? 'Wearing' : 'Owned',
                detail: `${label(item.slot)} · ${requirement(item.unlocked, item.pointsRequired)}`,
                art: <img src={`/mochi-world/illustrated/reward-${item.id}.png`} alt="" draggable={false} />,
                preview: <CatPreview appearance={companion.appearance} equipped={{ ...companion.equipped, [item.slot]: item.id }} facing={SLOT_FACING[item.slot] ?? 'down'} state="sit" size={176} />,
                action: item.unlocked && (wearing
                    ? { text: 'Take off', patch: { equipped: { [item.slot]: null } } }
                    : { text: `Wear ${item.name.toLowerCase()}`, patch: { equipped: { [item.slot]: item.id } } }),
            };
        }) },
        { id: 'appearance', title: 'Coats and eyes', items: companion.skins.map(skin => {
            const current = companion.appearance[skin.trait] === skin.value;
            const name = `${label(skin.value)} ${skin.trait === 'eyes' ? 'eyes' : 'coat'}`;
            const appearance = { ...companion.appearance, [skin.trait]: skin.value };
            return {
                id: `${skin.trait}:${skin.value}`, name, owned: skin.unlocked || current, state: current ? 'Wearing' : skin.unlocked ? 'Owned' : 'Locked',
                detail: requirement(skin.unlocked || current, skin.pointsRequired),
                art: <CatPreview appearance={appearance} facing={skin.trait === 'eyes' ? 'down' : 'right'} state={skin.trait === 'eyes' ? 'sit' : 'idle'} crop={skin.trait === 'eyes' ? 'face' : 'full'} size={72} />,
                preview: <CatPreview appearance={appearance} equipped={companion.equipped} state="sit" size={176} />,
                action: skin.unlocked && !current && { text: `Use the ${name.toLowerCase()}`, patch: { appearance: { [skin.trait]: skin.value } } },
            };
        }) },
        { id: 'furniture', title: 'Furniture', items: room.furniture.map(item => ({
            id: item.id, name: item.name, owned: item.owned, state: !item.owned ? 'Locked' : item.placed ? 'In your room' : 'Owned',
            detail: requirement(item.owned, item.pointsRequired),
            art: <img src={assetSrc(`furniture-${item.id}`)} alt="" draggable={false} />,
            preview: <img src={assetSrc(`furniture-${item.id}`)} alt="" draggable={false} />,
            room: item.owned && { text: item.placed ? 'See it in My room' : 'Place it in My room' },
        })) },
        { id: 'food', title: 'Food', items: companion.food.map(item => ({
            id: item.id, name: item.name, owned: item.unlocked, state: !item.unlocked ? 'Locked' : `× ${item.quantity}`,
            detail: `${requirement(item.unlocked, item.pointsRequired)}${item.unlocked ? ` · ${item.quantity} in your pantry` : ''}`,
            art: <img src={assetSrc(`food-${item.id}`)} alt="" draggable={false} />,
            preview: <img src={assetSrc(`food-${item.id}`)} alt="" draggable={false} />,
            room: item.unlocked && item.quantity > 0 && { text: 'Feed it in My room' },
        })) },
    ];
}
