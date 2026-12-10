import { footprint } from './roomRenderer.js';

// Companion engine for the personal room (Live mode). Pure functions: the room
// screen owns the state and calls `step` every frame.
//
// Activities and the sprite state each uses. The current cat sheets have
// idle, walk and sit rows; the other activities are composed from those rows
// plus small canvas effects (hearts, sleep "z"s, a bounce), so no new artwork
// is required. When richer animation rows arrive, only ACTIVITIES changes.
export const ACTIVITIES = Object.freeze({
    idle: { sprite: 'idle', effect: null, label: 'relaxing' },
    walking: { sprite: 'walk', effect: null, label: 'walking' },
    sitting: { sprite: 'sit', effect: null, label: 'sitting' },
    sleeping: { sprite: 'sit', effect: 'sleep', label: 'sleeping', breathe: true },
    eating: { sprite: 'sit', effect: 'eat', label: 'eating' },
    playing: { sprite: 'walk', effect: 'play', label: 'playing', bounce: true },
    happy: { sprite: 'idle', effect: 'hearts', label: 'happy', bounce: true },
    petted: { sprite: 'sit', effect: 'hearts', label: 'enjoying a pet' },
});

// What clicking each kind of object offers in Live mode. `activity` is what the
// companion does on arrival; `panel` is the side-panel tab or screen to open.
export const INTERACTIONS = Object.freeze({
    feed: { verb: 'Feed', activity: 'eating', panel: 'feed' },
    sleep: { verb: 'Nap', activity: 'sleeping', panel: null, toggle: true },
    wardrobe: { verb: 'Dress up', activity: 'sitting', panel: 'wardrobe' },
    library: { verb: 'Open Learning Library', activity: 'sitting', panel: 'library' },
    focus: { verb: 'Focus', activity: 'sitting', panel: 'focus' },
    play: { verb: 'Play', activity: 'playing', panel: null },
});

const ACTIVITY_MS = { eating: 2400, playing: 3200, happy: 1600, petted: 2000, sitting: 1800 };
const STEP_MS = 260; // time to cross one tile

// ---- walkable grid and paths ----
export function walkable(room, byId) {
    const { layout } = room;
    const grid = layout.tiles.map(row => [...row].map(ch => Boolean(layout.legend[ch]?.placeable)));
    for (const p of room.items) {
        const item = byId.get(p.itemId);
        if (!item || item.layer === 'floor') continue; // rugs can be walked on
        const { w, h } = footprint(item, p.rotation);
        for (let dy = 0; dy < h; dy += 1) for (let dx = 0; dx < w; dx += 1) {
            if (grid[p.y + dy]?.[p.x + dx] !== undefined) grid[p.y + dy][p.x + dx] = false;
        }
    }
    return grid;
}

const DIRS = [[0, 1], [1, 0], [0, -1], [-1, 0]];

// Breadth-first shortest path on the tile grid, excluding the start tile.
// Returns [] when already there and null when unreachable.
export function findPath(grid, from, goals) {
    const targets = new Set(goals.map(g => `${g.x},${g.y}`));
    if (targets.has(`${from.x},${from.y}`)) return [];
    const prev = new Map([[`${from.x},${from.y}`, null]]);
    const queue = [from];
    while (queue.length) {
        const cur = queue.shift();
        for (const [dx, dy] of DIRS) {
            const next = { x: cur.x + dx, y: cur.y + dy };
            const key = `${next.x},${next.y}`;
            if (prev.has(key) || !grid[next.y]?.[next.x]) continue;
            prev.set(key, cur);
            if (targets.has(key)) {
                const path = [next];
                for (let p = cur; p && `${p.x},${p.y}` !== `${from.x},${from.y}`; p = prev.get(`${p.x},${p.y}`)) path.unshift(p);
                return path;
            }
            queue.push(next);
        }
    }
    return null;
}

// Walkable tiles touching an item's footprint (where the companion stands to use it).
export function approachTiles(grid, item, placement) {
    const { w, h } = footprint(item, placement.rotation);
    const tiles = [];
    for (let x = placement.x; x < placement.x + w; x += 1) tiles.push({ x, y: placement.y + h }, { x, y: placement.y - 1 });
    for (let y = placement.y; y < placement.y + h; y += 1) tiles.push({ x: placement.x - 1, y }, { x: placement.x + w, y });
    return tiles.filter(t => grid[t.y]?.[t.x]);
}

const facingToward = (from, to) => {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 'right' : 'left';
    return dy < 0 ? 'up' : 'down';
};

// ---- state machine ----
// state: { x, y, path, segmentStart, activity, activityUntil, facing, pending, sleeping }
export function createCompanionState(spot) {
    return { x: spot.x, y: spot.y, path: [], segmentStart: 0, activity: 'idle', activityUntil: 0, facing: 'down', pending: null, sleeping: false };
}

// Send the companion somewhere. `pending` runs on arrival: { activity, target?, onArrive? }.
// Returns null when the destination cannot be reached.
export function goTo(state, grid, goals, now, pending = null) {
    const from = { x: Math.round(state.x), y: Math.round(state.y) };
    const path = findPath(grid, from, goals);
    if (path === null) return null;
    const next = { ...state, x: from.x, y: from.y, path, segmentStart: now, pending, sleeping: false };
    return path.length ? { ...next, activity: 'walking', facing: facingToward(from, path[0]) } : arrive(next, now);
}

function arrive(state, now) {
    const { pending } = state;
    if (!pending) return { ...state, path: [], activity: 'idle', activityUntil: 0, pending: null };
    const facing = pending.target ? facingToward(state, pending.target) : state.facing;
    const activity = pending.activity ?? 'idle';
    return { ...state, path: [], facing, activity, sleeping: activity === 'sleeping',
        activityUntil: activity === 'sleeping' ? Infinity : now + (ACTIVITY_MS[activity] ?? 1500), pending: null, arrived: pending };
}

// Advance by time. Returns the new state; `arrived` is set on the frame the
// companion reaches its destination (the caller runs the pending action once).
export function step(state, now) {
    let s = state.arrived ? { ...state, arrived: null } : state;
    if (s.path.length) {
        const progress = (now - s.segmentStart) / STEP_MS;
        if (progress < 1) {
            const target = s.path[0];
            const from = { x: Math.round(s.x), y: Math.round(s.y) };
            return { ...s, drawX: from.x + (target.x - from.x) * progress, drawY: from.y + (target.y - from.y) * progress };
        }
        const [reached, ...rest] = s.path;
        s = { ...s, x: reached.x, y: reached.y, drawX: reached.x, drawY: reached.y, path: rest, segmentStart: s.segmentStart + STEP_MS };
        if (rest.length) return { ...s, facing: facingToward(reached, rest[0]) };
        return arrive(s, now);
    }
    if (s.activity !== 'idle' && now >= s.activityUntil) return { ...s, activity: 'idle', drawX: s.x, drawY: s.y };
    return s.drawX === undefined ? { ...s, drawX: s.x, drawY: s.y } : s;
}

// Instant reactions where the companion stands (petting, a happy hop).
export const react = (state, activity, now) => ({ ...state, path: [], pending: null, sleeping: false, activity,
    activityUntil: now + (ACTIVITY_MS[activity] ?? 1500), drawX: state.x, drawY: state.y });

export const wake = (state, now) => react(state, 'happy', now);

// Pose for drawAvatar plus a vertical offset (in tiles) for bounce and breathing.
export function poseOf(state, now) {
    const meta = ACTIVITIES[state.activity] ?? ACTIVITIES.idle;
    let lift = 0;
    if (meta.bounce) lift = Math.abs(Math.sin(now / 160)) * 0.18;
    return { pose: { state: meta.sprite, facing: state.facing }, lift, effect: meta.effect, breathe: Boolean(meta.breathe), label: meta.label };
}
