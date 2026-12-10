import assert from 'node:assert/strict';
import test from 'node:test';
import { canPlace, createDraft, draftOps, isDirty, savePayload, snapToGrid, validateDraft } from './buildMode.js';
import { approachTiles, createCompanionState, findPath, goTo, poseOf, react, step, walkable } from './companionEngine.js';

const layout = {
    id: 'student-room', width: 10, height: 8, maxItems: 30,
    tiles: ['##########', '#........#', '#........#', '#........#', '#........#', '#........#', '#........#', '####D#####'],
    legend: { '#': { placeable: false }, '.': { placeable: true }, D: { placeable: false } },
};
const furniture = [
    { id: 'desk-study', name: 'Study desk', footprint: { w: 2, h: 1 }, layer: 'object', interaction: 'focus', owned: true },
    { id: 'rug-round', name: 'Round rug', footprint: { w: 2, h: 2 }, layer: 'floor', owned: true },
    { id: 'bed-cozy', name: 'Cozy bed', footprint: { w: 2, h: 2 }, layer: 'object', interaction: 'sleep', owned: false },
    { id: 'feeding-station', name: 'Feeding station', footprint: { w: 1, h: 1 }, layer: 'object', interaction: 'feed', owned: true },
];
const byId = new Map(furniture.map(f => [f.id, f]));
const room = items => ({ layout, furniture, version: 3, items });

test('build: validation mirrors the server rules', () => {
    assert.equal(validateDraft(layout, [{ itemId: 'desk-study', x: 1, y: 1, rotation: 0 }], byId), null);
    assert.equal(validateDraft(layout, [{ itemId: 'desk-study', x: 8, y: 1, rotation: 0 }], byId).code, 'INVALID_PLACEMENT');
    assert.equal(validateDraft(layout, [{ itemId: 'feeding-station', x: 4, y: 7, rotation: 0 }], byId).code, 'INVALID_PLACEMENT', 'door');
    assert.equal(validateDraft(layout, [{ itemId: 'desk-study', x: 1, y: 1 }, { itemId: 'feeding-station', x: 2, y: 1 }], byId).code, 'OVERLAP');
    assert.equal(validateDraft(layout, [{ itemId: 'rug-round', x: 1, y: 1 }, { itemId: 'desk-study', x: 1, y: 1 }], byId), null, 'rug under desk');
    assert.equal(validateDraft(layout, [{ itemId: 'desk-study', x: 1, y: 1 }, { itemId: 'desk-study', x: 4, y: 4 }], byId).code, 'ITEM_ALREADY_PLACED');
    // A 2x1 desk rotated to 1x2 fits against the right wall.
    assert.equal(validateDraft(layout, [{ itemId: 'desk-study', x: 8, y: 1, rotation: 90 }], byId), null);
});

test('build: draft add, move, rotate, store, undo, redo and save payload', () => {
    let draft = createDraft(room([{ placementId: 'a1b2c3d4e5f60718', itemId: 'desk-study', x: 1, y: 1, rotation: 0 }]));
    assert.equal(isDirty(draft), false);
    draft = draftOps.add(draft, byId.get('bed-cozy'), { itemId: 'bed-cozy', x: 4, y: 4 });
    assert.equal(draft.items.length, 1, 'locked furniture is never added');
    draft = draftOps.add(draft, byId.get('feeding-station'), { itemId: 'feeding-station', x: 5, y: 5 });
    draft = draftOps.move(draft, 'a1b2c3d4e5f60718', 2, 3);
    draft = draftOps.rotate(draft, 'a1b2c3d4e5f60718');
    assert.equal(isDirty(draft), true);
    assert.deepEqual(savePayload(draft), { expectedVersion: 3, items: [
        { placementId: 'a1b2c3d4e5f60718', itemId: 'desk-study', x: 2, y: 3, rotation: 90 },
        { itemId: 'feeding-station', x: 5, y: 5, rotation: 0 },
    ] });
    draft = draftOps.undo(draftOps.undo(draft));
    assert.deepEqual(draft.items[0], { key: 'a1b2c3d4e5f60718', placementId: 'a1b2c3d4e5f60718', itemId: 'desk-study', x: 1, y: 1, rotation: 0 });
    draft = draftOps.redo(draft);
    assert.equal(draft.items[0].x, 2);
    const stored = draftOps.store(draft, 'a1b2c3d4e5f60718');
    assert.equal(stored.items.length, 1);
    assert.equal(draftOps.undo(stored).items.length, 2);
});

test('build: canPlace checks the candidate against every other item; snapping centres the item', () => {
    const items = [{ key: 'k1', itemId: 'desk-study', x: 1, y: 1, rotation: 0 }];
    assert.equal(canPlace(layout, items, byId, { key: 'k1', itemId: 'desk-study', x: 1, y: 2, rotation: 0 }), null, 'moving onto its own old cells');
    assert.equal(canPlace(layout, items, byId, { key: 'new', itemId: 'feeding-station', x: 2, y: 1, rotation: 0 }).code, 'OVERLAP');
    assert.deepEqual(snapToGrid(byId.get('desk-study'), 0, 4.6, 3.4), { x: 4, y: 3 });
    assert.deepEqual(snapToGrid(byId.get('desk-study'), 90, 4.6, 3.4), { x: 4, y: 2 });
});

test('engine: walkable grid, shortest paths and approach tiles', () => {
    const r = room([{ placementId: 'p1', itemId: 'desk-study', x: 2, y: 1, rotation: 0 }, { placementId: 'p2', itemId: 'rug-round', x: 4, y: 4, rotation: 0 }]);
    const grid = walkable(r, byId);
    assert.equal(grid[1][2], false, 'desk blocks');
    assert.equal(grid[4][4], true, 'rugs are walkable');
    assert.equal(grid[7][4], false, 'door is not walkable');
    const path = findPath(grid, { x: 1, y: 1 }, [{ x: 4, y: 1 }]);
    assert.equal(path.length, 5, 'walks around the desk');
    assert.ok(path.every(t => grid[t.y][t.x]));
    assert.deepEqual(findPath(grid, { x: 1, y: 1 }, [{ x: 1, y: 1 }]), []);
    assert.equal(findPath(grid, { x: 1, y: 1 }, [{ x: 0, y: 0 }]), null);
    const tiles = approachTiles(grid, byId.get('desk-study'), { x: 2, y: 1, rotation: 0 });
    assert.deepEqual(tiles.map(t => `${t.x},${t.y}`).sort(), ['1,1', '2,2', '3,2', '4,1']);
});

test('engine: companion walks to an object, then acts on arrival exactly once', () => {
    const r = room([{ placementId: 'p1', itemId: 'feeding-station', x: 5, y: 1, rotation: 0 }]);
    const grid = walkable(r, byId);
    let s = createCompanionState({ x: 1, y: 3 });
    s = goTo(s, grid, approachTiles(grid, byId.get('feeding-station'), { x: 5, y: 1, rotation: 0 }), 0,
        { activity: 'eating', target: { x: 5, y: 1 }, interaction: 'feed', placementId: 'p1' });
    assert.equal(s.activity, 'walking');
    assert.equal(poseOf(s, 0).pose.state, 'walk');
    let arrivals = 0;
    for (let t = 0; t <= 5000; t += 40) {
        s = step(s, t);
        if (s.arrived) arrivals += 1;
    }
    assert.equal(arrivals, 1);
    assert.equal(s.activity, 'idle', 'eating finished after its duration');
    assert.ok(Math.abs(s.x - 5) + Math.abs(s.y - 1) === 1, 'standing next to the station');
});

test('engine: sleeping lasts until woken; reactions; unreachable targets', () => {
    const grid = walkable(room([]), byId);
    let s = createCompanionState({ x: 3, y: 3 });
    s = goTo(s, grid, [{ x: 3, y: 3 }], 0, { activity: 'sleeping' });
    assert.equal(s.activity, 'sleeping');
    assert.equal(s.sleeping, true);
    assert.equal(step(s, 1e9).activity, 'sleeping');
    assert.equal(poseOf(s, 0).effect, 'sleep');
    s = react(s, 'petted', 0);
    assert.equal(s.sleeping, false);
    assert.equal(poseOf(s, 0).effect, 'hearts');
    assert.equal(step(s, 10_000).activity, 'idle');
    assert.equal(goTo(s, grid, [{ x: 0, y: 0 }], 0), null);
});

import { styledRoomDraft } from './buildMode.js';
test('suggested arrangement uses owned items, keeps old placement IDs and can be undone',async()=>{
  const {DEFAULT_CATALOGUE}=await import('../../../../../server/src/features/mochi-world/companion/catalog.js');
  const all=DEFAULT_CATALOGUE.furniture.map(f=>({...f,owned:true}));
  const old=[{placementId:'existing-desk',itemId:'desk-study',x:1,y:2,rotation:0}];
  const full={layout,furniture:all,version:9,items:old};const draft=styledRoomDraft(full);
  assert.ok(draft);assert.equal(draft.items.length,all.length);assert.equal(validateDraft(layout,draft.items,new Map(all.map(f=>[f.id,f]))),null);
  assert.equal(draft.items.find(p=>p.itemId==='desk-study').placementId,'existing-desk');
  assert.equal(savePayload(draft).expectedVersion,9);assert.deepEqual(draftOps.undo(draft).items,createDraft(full).items);assert.equal(full.items,old);
  const starter=all.map(f=>({...f,owned:f.unlock.type==='STARTER'}));const small=styledRoomDraft({...full,furniture:starter});
  assert.ok(small);assert.equal(small.items.length,starter.filter(f=>f.owned).length);assert.ok(small.items.every(p=>starter.find(f=>f.id===p.itemId).owned));
  const grid=walkable({...full,items:draft.items},new Map(all.map(f=>[f.id,f])));
  for(const p of draft.items){const f=all.find(f=>f.id===p.itemId);if(f.interaction)assert.ok(approachTiles(grid,f,p).length>0,`${f.id} approachable`);}
});
