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
