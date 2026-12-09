import assert from 'node:assert/strict';
import test from 'node:test';
import { loadCatalogue } from '../src/features/mochi-world/companion/catalog.js';
import { loadRoomLayout, validateLayout } from '../src/features/mochi-world/room/layout.js';
import { createRoomService } from '../src/features/mochi-world/room/service.js';
import { MochiWorldError } from '../src/features/mochi-world/service.js';

const A = { id: 'u-a', studentId: '650000000000000000000001', actor: 'normal_student' };
const B = { id: 'u-b', studentId: '650000000000000000000002', actor: 'advising_student' };

function memoryRoomStore() {
    const rooms = new Map();
    return {
        rooms,
        async getOrCreate(studentId, layoutId) {
            if (!rooms.has(studentId)) rooms.set(studentId, { studentId, layoutId, items: [], version: 0 });
            return structuredClone(rooms.get(studentId));
        },
        async replaceItems(studentId, version, items) {
            const room = rooms.get(studentId);
            if (!room || room.version !== version) return null;
            room.items = structuredClone(items);
            room.version += 1;
            return structuredClone(room);
        },
    };
}

function setup(pointsByStudent = {}) {
    const store = memoryRoomStore();
    const room = createRoomService({ store, points: async studentId => ({ points: pointsByStudent[studentId] ?? 0 }) });
    return { room, store };
}
const rejects = (promise, status, code) => assert.rejects(promise, e => e instanceof MochiWorldError && e.status === status && e.code === code);

test('room: one persistent room per student with starter furniture owned', async () => {
    const { room } = setup();
    const view = await room.get(A);
    assert.equal(view.version, 0);
    assert.deepEqual(view.items, []);
    assert.equal(view.furniture.find(f => f.id === 'desk-study').owned, true);
    assert.equal(view.furniture.find(f => f.id === 'bed-cozy').owned, false);
    const placed = await room.place(A, { itemId: 'desk-study', x: 1, y: 1, expectedVersion: 0 });
    assert.equal(placed.items.length, 1);
    assert.equal((await room.get(A)).items.length, 1, 'persisted');
    assert.equal((await room.get(B)).items.length, 0, 'rooms are per student');
});

test('room: ownership, duplicates, walls, door and overlap are rejected server-side', async () => {
    const { room } = setup({ [A.studentId]: 450 });
    await rejects(room.place(A, { itemId: 'bed-cozy', x: 1, y: 1, expectedVersion: 0 }), 403, 'MOCHI_WORLD_ITEM_LOCKED');
    await rejects(room.place(A, { itemId: 'no-such-item', x: 1, y: 1, expectedVersion: 0 }), 404, 'MOCHI_WORLD_NOT_FOUND');
    await rejects(room.place(A, { itemId: 'desk-study', x: 0, y: 1, expectedVersion: 0 }), 422, 'MOCHI_WORLD_INVALID_PLACEMENT');
    await rejects(room.place(A, { itemId: 'desk-study', x: 8, y: 1, expectedVersion: 0 }), 422, 'MOCHI_WORLD_INVALID_PLACEMENT');
    await rejects(room.place(A, { itemId: 'chair-cushion', x: 4, y: 7, expectedVersion: 0 }), 422, 'MOCHI_WORLD_INVALID_PLACEMENT');
    let view = await room.place(A, { itemId: 'desk-study', x: 1, y: 1, expectedVersion: 0 });
    await rejects(room.place(A, { itemId: 'desk-study', x: 4, y: 4, expectedVersion: view.version }), 409, 'MOCHI_WORLD_ITEM_ALREADY_PLACED');
    await rejects(room.place(A, { itemId: 'chair-cushion', x: 2, y: 1, expectedVersion: view.version }), 422, 'MOCHI_WORLD_OVERLAP');
    // A rug (floor layer) may sit under the desk (object layer).
    view = await room.place(A, { itemId: 'rug-round', x: 1, y: 1, expectedVersion: view.version });
    // Rotation swaps the footprint: a 2x1 desk rotated is 1x2.
    view = await room.place(A, { itemId: 'chair-cushion', x: 3, y: 1, expectedVersion: view.version });
    const desk = view.items.find(p => p.itemId === 'desk-study');
    await rejects(room.move(A, desk.placementId, { x: 3, y: 1, rotation: 90, expectedVersion: view.version }), 422, 'MOCHI_WORLD_OVERLAP');
    view = await room.move(A, desk.placementId, { x: 6, y: 5, rotation: 90, expectedVersion: view.version });
    assert.deepEqual(view.items.find(p => p.itemId === 'desk-study'), { ...desk, x: 6, y: 5, rotation: 90 });
    view = await room.remove(A, desk.placementId, { expectedVersion: view.version });
    assert.equal(view.items.some(p => p.itemId === 'desk-study'), false);
    view = await room.place(A, { itemId: 'desk-study', x: 4, y: 4, expectedVersion: view.version });
    assert.equal(view.furniture.find(f => f.id === 'desk-study').placed, true, 'removed item can be placed again');
});

test('room: stale versions from another device are refused with the current room', async () => {
    const { room } = setup();
    await room.place(A, { itemId: 'desk-study', x: 1, y: 1, expectedVersion: 0 });
    await assert.rejects(room.place(A, { itemId: 'chair-cushion', x: 5, y: 5, expectedVersion: 0 }),
        e => e.status === 409 && e.code === 'MOCHI_WORLD_ROOM_CHANGED' && e.details.room.items.length === 1);
    // Concurrent placements of the same item from two devices: exactly one wins.
    const { room: r2 } = setup();
    const results = await Promise.allSettled([
        r2.place(A, { itemId: 'chair-cushion', x: 1, y: 1, expectedVersion: 0 }),
        r2.place(A, { itemId: 'chair-cushion', x: 5, y: 5, expectedVersion: 0 }),
    ]);
    assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
    assert.equal((await r2.get(A)).items.length, 1);
});

test('room: other students cannot touch your placements; layout and catalogue validation fail closed', async () => {
    const { room } = setup();
    const view = await room.place(A, { itemId: 'desk-study', x: 1, y: 1, expectedVersion: 0 });
    const id = view.items[0].placementId;
    await rejects(room.move(B, id, { x: 2, y: 2, expectedVersion: 0 }), 404, 'MOCHI_WORLD_NOT_FOUND');
    await rejects(room.remove(B, id, { expectedVersion: 0 }), 404, 'MOCHI_WORLD_NOT_FOUND');
    assert.throws(() => loadRoomLayout({ id: 'x', version: 1, tiles: ['###', '#.', '###'], legend: { '#': { asset: 'a', placeable: false }, '.': { asset: 'b', placeable: true } }, maxItems: 5 }));
    const bad = structuredClone(loadCatalogue());
    bad.furniture.push({ ...bad.furniture[0] });
    assert.throws(() => loadCatalogue(bad), /Duplicate/);
    const layout = loadRoomLayout();
    const byId = new Map(loadCatalogue().furniture.map(f => [f.id, f]));
    const tooMany = Array.from({ length: layout.maxItems + 1 }, (_, i) => ({ itemId: 'chair-cushion', x: 1, y: 1, rotation: 0, placementId: String(i) }));
    assert.equal(validateLayout(layout, tooMany, byId).code, 'ROOM_FULL');
});
