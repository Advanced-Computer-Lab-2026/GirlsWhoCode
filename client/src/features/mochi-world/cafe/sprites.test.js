import assert from 'node:assert/strict';
import test from 'node:test';
import { avatarState, DECORATIONS, frameFor, seatFacing, SPRITE_SHEET, WALK_HOLD_MS } from './sprites.js';
import { createGeometry } from './geometry.js';

const map = {
    id: 'study-cafe', tiles: ['#####', '#...#', '#.T.#', '#...#', '#####'],
    legend: { '#': { asset: 'wall', walkable: false }, '.': { asset: 'floor', walkable: true }, T: { asset: 'table', walkable: false } },
    spawns: [{ x: 1, y: 1 }],
    tables: [{ id: 't', tiles: [{ x: 2, y: 2 }], seats: [{ x: 2, y: 1 }, { x: 1, y: 2 }, { x: 3, y: 2 }, { x: 2, y: 3 }] }],
};

test('sprite contract: frame rows follow direction order and columns follow animation order', () => {
    assert.deepEqual(SPRITE_SHEET.directions, ['down', 'left', 'right', 'up']);
    assert.deepEqual(frameFor({ state: 'walk', facing: 'up' }, 0), { col: 2, row: 3 });
    const fps = SPRITE_SHEET.animations.walk.fps;
    assert.deepEqual(frameFor({ state: 'walk', facing: 'left' }, 1000 / fps), { col: 3, row: 1 });
    assert.deepEqual(frameFor({ state: 'walk', facing: 'left' }, 4000 / fps), { col: 2, row: 1 }, 'loops');
    assert.deepEqual(frameFor({ state: 'sit', facing: 'right' }, 0), { col: 6, row: 2 });
    assert.deepEqual(frameFor({ state: 'unknown', facing: 'nowhere' }, 0), { col: 0, row: 0 }, 'falls back to idle/down');
    for (const layers of Object.values(SPRITE_SHEET.layers)) assert.deepEqual([...layers].sort(), ['back', 'body', 'head', 'neck']);
});

test('avatar state: walking briefly after a move, sitting only when seated at a table', () => {
    assert.equal(avatarState({}, { now: 1000, lastMovedAt: 1000 - WALK_HOLD_MS + 1 }), 'walk');
    assert.equal(avatarState({}, { now: 1000, lastMovedAt: 1000 - WALK_HOLD_MS - 1 }), 'idle');
    assert.equal(avatarState({ tableId: 't' }, { now: 0, seated: true }), 'sit');
    assert.equal(avatarState({ tableId: null }, { now: 10_000, seated: true }), 'idle');
});

test('seated cats face their table', () => {
    assert.equal(seatFacing(map, { x: 2, y: 1 }), 'down');
    assert.equal(seatFacing(map, { x: 2, y: 3 }), 'up');
    assert.equal(seatFacing(map, { x: 1, y: 2 }), 'right');
    assert.equal(seatFacing(map, { x: 3, y: 2 }), 'left');
    assert.equal(seatFacing(map, { x: 1, y: 1 }), null);
});

test('decorations never change collision geometry', () => {
    const before = createGeometry(map);
    DECORATIONS[map.id] = [{ asset: 'decor-plant', x: 1, y: 1, layer: 'over' }, { asset: 'decor-rug', x: 3, y: 3, w: 1, h: 1 }];
    const after = createGeometry(map);
    assert.equal(before.walkable(1, 1), true);
    assert.equal(before.walkable(2, 2), false);
    for (let y = 0; y < 5; y += 1) for (let x = 0; x < 5; x += 1) {
        assert.equal(after.walkable(x, y), before.walkable(x, y));
    }
    DECORATIONS[map.id] = [];
});

test('in-world table selection: tables are found by furniture or seat tile, and from adjacent tiles', async () => {
    const { tableAtTile, tableNear, tableBounds } = await import('./sprites.js');
    assert.equal(tableAtTile(map, 2, 2)?.id, 't', 'table furniture');
    assert.equal(tableAtTile(map, 2, 1)?.id, 't', 'a seat');
    assert.equal(tableAtTile(map, 1, 1), null);
    assert.equal(tableNear(map, 2, 3)?.id, 't', 'standing on a seat');
    assert.equal(tableNear(map, 1, 1)?.id, 't', 'next to a seat');
    assert.deepEqual(tableBounds(map.tables[0]), { x: 1, y: 1, w: 3, h: 3 });
});

test('artwork: every registered sheet and asset exists and follows the contract', async () => {
    const { existsSync, readFileSync } = await import('node:fs');
    const { fileURLToPath } = await import('node:url');
    const { SHEETS, COATS, EYES, ACCESSORY_IDS, LOGICAL_TILE } = await import('./sprites.js');
    const { ASSETS } = await import('./assets.js');
    const { DEFAULT_CATALOGUE } = await import('../../../../../server/src/features/mochi-world/companion/catalog.js');
    const publicDir = fileURLToPath(new URL('../../../../public', import.meta.url));
    const png = src => {
        const file = `${publicDir}${src}`;
        assert.ok(existsSync(file), `${src} exists`);
        const bytes = readFileSync(file);
        return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
    };
    assert.equal(Object.keys(SHEETS).length, COATS.length * EYES.length + ACCESSORY_IDS.length);
    for (const src of Object.values(SHEETS)) {
        assert.deepEqual(png(src), { width: SPRITE_SHEET.frameWidth * 8, height: SPRITE_SHEET.frameHeight * 4 }, src);
    }
    assert.equal(SPRITE_SHEET.frameWidth * SPRITE_SHEET.pixelScale, LOGICAL_TILE * 2);
    assert.equal(SPRITE_SHEET.anchor.x, SPRITE_SHEET.frameWidth / 2);
    assert.ok(SPRITE_SHEET.anchor.y < SPRITE_SHEET.frameHeight);
    // Catalogue ids are fixed: every coat, eye colour, accessory, furniture item and food has art.
    assert.deepEqual([...COATS].sort(), [...DEFAULT_CATALOGUE.appearance.coat].sort());
    assert.deepEqual([...EYES].sort(), [...DEFAULT_CATALOGUE.appearance.eyes].sort());
    assert.deepEqual([...ACCESSORY_IDS].sort(), DEFAULT_CATALOGUE.items.map(a => a.id).sort());
    // Interactive room objects added by the companion engine whose illustrated
    // art has been requested but not delivered yet; they render as token
    // blocks and catalogue icons meanwhile. Remove an id once its art lands.
    const PENDING_ARTWORK = new Set();
    for (const id of PENDING_ARTWORK) {
        assert.equal(ASSETS[`furniture-${id}`], undefined, `${id} now has art: remove it from PENDING_ARTWORK`);
        assert.ok(DEFAULT_CATALOGUE.furniture.some(f => f.id === id), `${id} is still in the catalogue`);
    }
    for (const item of DEFAULT_CATALOGUE.furniture) {
        if (PENDING_ARTWORK.has(item.id)) continue;
        const art = png(ASSETS[`furniture-${item.id}`].src);
        // Illustrated art covers its footprint at 128 px per tile (taller art may extend upwards).
        assert.equal(art.width, item.footprint.w * 128, `${item.id} width`);
        assert.ok(art.height >= item.footprint.h * 128, `${item.id} height`);
        const rotated = png(ASSETS[`furniture-${item.id}-r90`].src);
        assert.equal(rotated.width, item.footprint.h * 128);
        assert.ok(rotated.height >= item.footprint.w * 128);
    }
    for (const food of DEFAULT_CATALOGUE.food) png(ASSETS[`food-${food.id}`].src);
    for (const [key, asset] of Object.entries(ASSETS)) if (asset.src) {
        const size = png(asset.src);
        assert.ok(size.width > 0 && size.height > 0, `${key} has positive image dimensions`);
    }
    assert.deepEqual(png(ASSETS['scene-cafe'].src), { width: 20 * 128, height: 13 * 128 });
    assert.deepEqual(png(ASSETS['scene-home'].src), { width: 10 * 128, height: 10 * 128 });
});
