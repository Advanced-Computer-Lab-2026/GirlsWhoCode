import { footprint } from './roomRenderer.js';

// Build mode: a local draft of the room layout with undo/redo. Nothing is sent
// until Save, which replaces the whole layout in one server write
// (PUT /room/layout). The server re-validates everything; the checks here
// mirror server/src/features/mochi-world/room/layout.js so the preview and the
// server agree on what is valid.

export function validateDraft(layout, items, byId) {
    if (items.length > layout.maxItems) return { code: 'ROOM_FULL', message: `A room can hold at most ${layout.maxItems} items.` };
    const used = new Set();
    const occupied = { floor: new Map(), object: new Map() };
    for (const placement of items) {
        const item = byId.get(placement.itemId);
        if (!item) return { code: 'UNKNOWN_ITEM', message: 'That furniture does not exist.', key: placement.key };
        if (used.has(placement.itemId)) return { code: 'ITEM_ALREADY_PLACED', message: `${item.name} is already in your room.`, key: placement.key };
        used.add(placement.itemId);
        const problem = placementProblem(layout, item, placement, occupied, byId);
        if (problem) return { ...problem, key: placement.key };
        markCells(item, placement, occupied);
    }
    return null;
}

const cellsOf = (item, p) => {
    const { w, h } = footprint(item, p.rotation);
    const cells = [];
    for (let dy = 0; dy < h; dy += 1) for (let dx = 0; dx < w; dx += 1) cells.push([p.x + dx, p.y + dy]);
    return cells;
};

function placementProblem(layout, item, placement, occupied, byId) {
    for (const [x, y] of cellsOf(item, placement)) {
        const ch = layout.tiles[y]?.[x];
        if (!ch || !layout.legend[ch]?.placeable) return { code: 'INVALID_PLACEMENT', message: `${item.name} must be placed on the floor, inside the room.` };
        const other = occupied[item.layer].get(`${x},${y}`);
        if (other) return { code: 'OVERLAP', message: `${item.name} overlaps ${byId.get(other)?.name ?? 'another item'}.` };
    }
    return null;
}

function markCells(item, placement, occupied) {
    for (const [x, y] of cellsOf(item, placement)) occupied[item.layer].set(`${x},${y}`, placement.itemId);
}

// Whether `candidate` could go at its position given every other draft item.
export function canPlace(layout, items, byId, candidate) {
    const item = byId.get(candidate.itemId);
    if (!item) return { code: 'UNKNOWN_ITEM', message: 'That furniture does not exist.' };
    if (items.some(p => p.key !== candidate.key && p.itemId === candidate.itemId)) {
        return { code: 'ITEM_ALREADY_PLACED', message: `${item.name} is already in your room.` };
    }
    const others = items.filter(p => p.key !== candidate.key);
    if (!items.some(p => p.key === candidate.key) && others.length + 1 > layout.maxItems) {
        return { code: 'ROOM_FULL', message: `A room can hold at most ${layout.maxItems} items.` };
    }
    const occupied = { floor: new Map(), object: new Map() };
    others.forEach(p => { const other = byId.get(p.itemId); if (other) markCells(other, p, occupied); });
    return placementProblem(layout, item, candidate, occupied, byId);
}

// ---- draft with history ----
let counter = 0;
const keyFor = placementId => placementId ?? `new-${(counter += 1)}`;

export function createDraft(room) {
    const items = room.items.map(p => ({ key: p.placementId, placementId: p.placementId, itemId: p.itemId, x: p.x, y: p.y, rotation: p.rotation ?? 0 }));
    return { items, past: [], future: [], baseVersion: room.version, original: items };
}

const commit = (draft, items) => ({ ...draft, items, past: [...draft.past, draft.items].slice(-100), future: [] });

export const draftOps = {
    // Add an owned item that is not in the room yet. Locked items never enter the draft.
    add(draft, furniture, { itemId, x, y, rotation = 0 }) {
        if (!furniture?.owned) return draft;
        return commit(draft, [...draft.items, { key: keyFor(null), placementId: null, itemId, x, y, rotation }]);
    },
    move(draft, key, x, y) {
        return commit(draft, draft.items.map(p => (p.key === key ? { ...p, x, y } : p)));
    },
    rotate(draft, key) {
        return commit(draft, draft.items.map(p => (p.key === key ? { ...p, rotation: p.rotation === 90 ? 0 : 90 } : p)));
    },
    store(draft, key) {
        return commit(draft, draft.items.filter(p => p.key !== key));
    },
    undo(draft) {
        if (!draft.past.length) return draft;
        return { ...draft, items: draft.past.at(-1), past: draft.past.slice(0, -1), future: [draft.items, ...draft.future] };
    },
    redo(draft) {
        if (!draft.future.length) return draft;
        return { ...draft, items: draft.future[0], past: [...draft.past, draft.items], future: draft.future.slice(1) };
    },
};

export const isDirty = draft => JSON.stringify(draft.items.map(strip)) !== JSON.stringify(draft.original.map(strip));
const strip = ({ placementId, itemId, x, y, rotation }) => ({ placementId, itemId, x, y, rotation });

// Body for PUT /room/layout.
export const savePayload = draft => ({
    expectedVersion: draft.baseVersion,
    items: draft.items.map(({ placementId, itemId, x, y, rotation }) => ({ ...(placementId ? { placementId } : {}), itemId, x, y, rotation })),
});

// The draft as a room object, so the normal renderer can draw it.
export const draftRoom = (room, draft) => ({
    ...room,
    items: draft.items.map(p => ({ placementId: p.key, itemId: p.itemId, x: p.x, y: p.y, rotation: p.rotation })),
});

// Snap a pointer position (in tiles, fractional) to the item's top-left tile so
// the item is centred under the pointer.
export function snapToGrid(item, rotation, tileX, tileY) {
    const { w, h } = footprint(item, rotation);
    return { x: Math.round(tileX - w / 2), y: Math.round(tileY - h / 2) };
}

// A reversible suggested layout, using only owned inventory. Never writes to the
// server: Save still goes through the existing layout version and validation.
// Existing placement IDs are preserved so the suggested arrangement is a move,
// not a new acquisition. Unknown items remain in their original locations.
export function styledRoomDraft(room) {
    if(room.layout.id!=='student-room'||room.layout.width!==10||room.layout.height!==8)return null;
    const initial=createDraft(room),byId=new Map(room.furniture.map(f=>[f.id,f]));
    const zones=[['bookshelf-tall',1,1],['lamp-reading',2,2],['chair-cushion',1,4],['desk-study',4,1],['wardrobe',8,1],['plant-potted',7,1],['cat-tree',8,3],['bed-cozy',6,4],['feeding-station',2,5],['toy-basket',3,2],['rug-round',4,5]];
    const known=new Set(zones.map(z=>z[0]));
    const items=initial.items.filter(p=>!known.has(p.itemId));
    for(const [itemId,x,y] of zones){
        const item=byId.get(itemId);if(!item?.owned)continue;
        const old=initial.items.find(p=>p.itemId===itemId);
        const candidate={key:old?.key??keyFor(null),placementId:old?.placementId??null,itemId,x,y,rotation:0};
        if(canPlace(room.layout,items,byId,candidate))return null;
        items.push(candidate);
    }
    if(validateDraft(room.layout,items,byId))return null;
    return commit(initial,items);
}
