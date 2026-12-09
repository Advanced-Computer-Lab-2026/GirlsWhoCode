// Art Pack V2 sprite-sheet contract (configurable). See
// Docs/mochi-world/asset-contract.md for the exact rules artists follow.
//
// Everything here is data: change frame sizes, frame order, layer order or
// anchors without touching the renderer. Sheets that are not listed fall back
// to the Art Pack V1 static sprites in assets.js (backwards compatible).
export const SPRITE_SHEET = Object.freeze({
    frameWidth: 48,
    frameHeight: 48,
    // The frame pixel placed on the bottom-centre point of the avatar's tile.
    anchor: { x: 24, y: 46 },
    // Row order in every sheet.
    directions: ['down', 'left', 'right', 'up'],
    // Column indices per animation, left to right.
    animations: {
        idle: { frames: [0, 1], fps: 2 },
        walk: { frames: [2, 3, 4, 5], fps: 8 },
        sit: { frames: [6, 7], fps: 1 },
    },
    // Back-to-front draw order per direction ("body" is the cat sheet).
    layers: {
        down: ['back', 'body', 'neck', 'head'],
        left: ['back', 'body', 'neck', 'head'],
        right: ['back', 'body', 'neck', 'head'],
        up: ['neck', 'body', 'head', 'back'],
    },
});

// Registered V2 sheets. Add an entry only when the PNG exists, e.g.
//   'cat-ginger-amber': '/mochi-world/v2/cat-ginger-amber.png'
//   'acc-scarf-study':  '/mochi-world/v2/acc-scarf-study.png'
export const SHEETS = {};

// Purely visual cafe decorations, keyed by server map id. They are never used
// for movement or collision (geometry.js reads only the server map).
//   { asset: 'decor-plant', x, y, w = 1, h = 1, layer: 'under' | 'over' }
// "under" draws below avatars, "over" above them (e.g. hanging lights).
export const DECORATIONS = {
    'study-cafe': [],
};

export const WALK_HOLD_MS = 320;

export function sheetSrc(key) {
    return SHEETS[key] ?? null;
}

// Which frame to draw for an avatar at time `now` (ms).
export function frameFor({ state, facing }, now, sheet = SPRITE_SHEET) {
    const animation = sheet.animations[state] ?? sheet.animations.idle;
    const index = Math.floor((now / 1000) * animation.fps) % animation.frames.length;
    const row = Math.max(0, sheet.directions.indexOf(facing));
    return { col: animation.frames[index], row };
}

// Avatar state from presence data. `lastMovedAt` is client-side timing only.
export function avatarState(participant, { now, lastMovedAt = 0, seated = false }) {
    if (seated && participant.tableId) return 'sit';
    return now - lastMovedAt < WALK_HOLD_MS ? 'walk' : 'idle';
}

// A seated cat faces the table tile next to its seat (if any).
export function seatFacing(map, seat) {
    const table = map.tables.find(t => t.seats.some(s => s.x === seat.x && s.y === seat.y));
    if (!table) return null;
    const near = [['down', 0, 1], ['up', 0, -1], ['left', -1, 0], ['right', 1, 0]];
    for (const [facing, dx, dy] of near) {
        if (table.tiles.some(t => t.x === seat.x + dx && t.y === seat.y + dy)) return facing;
    }
    return null;
}
