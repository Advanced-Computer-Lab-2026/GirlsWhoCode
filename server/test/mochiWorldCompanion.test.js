import assert from 'node:assert/strict';
import test from 'node:test';
import { createMochiWorldService } from '../src/features/mochi-world/service.js';
import { createCompanionService } from '../src/features/mochi-world/companion/service.js';
import { loadCatalogue, DEFAULT_CATALOGUE } from '../src/features/mochi-world/companion/catalog.js';
import { createClock, createFakeAcademic, createMemoryStore } from './helpers/mochiWorldMemoryStore.js';
import { createPhase2MemoryStore } from './helpers/mochiWorldPhase2Memory.js';

const S1 = { id: 'u00000000000000000000001', studentId: 'b00000000000000000000001', actor: 'normal_student' };
const S2 = { id: 'u00000000000000000000002', studentId: 'b00000000000000000000002', actor: 'advising_student' };
const rejects = (promise, code) => assert.rejects(promise, error => error.code === code);

function setup() {
    const store = createMemoryStore();
    const clock = createClock('2026-12-09T08:00:00Z');
    const phase1 = createMochiWorldService({ store, clock, academic: createFakeAcademic() });
    const companion = createCompanionService({ store: createPhase2MemoryStore(store), clock });
    return { phase1, companion, clock, store };
}
let n = 0;
async function completeSession(phase1, clock, identity, minutes) {
    const { session } = await phase1.startSession(identity, { requestId: `reward-${String(n += 1).padStart(6, '0')}`, plannedMinutes: minutes });
    clock.advance(minutes);
    await phase1.actOnSession(identity, session.id, 'complete', { expectedVersion: 0 });
}

test('rewards: concurrent claims grant each milestone exactly once', async () => {
    const { phase1, companion, clock } = setup();
    await completeSession(phase1, clock, S1, 30);
    await completeSession(phase1, clock, S1, 45);
    await completeSession(phase1, clock, S1, 10); // too short: never reward eligible, no milestone
    const results = await Promise.all(Array.from({ length: 6 }, () => companion.claimRewards(S1)));
    assert.equal(results.reduce((sum, r) => sum + r.granted, 0), 2);
    assert.equal(results.reduce((sum, r) => sum + r.pointsAdded, 0), (30 + 5) + (45 + 5), 'points reported once across concurrent claims');
    assert.equal(results.flatMap(r => r.newlyUnlocked).filter(i => i.id === 'bow-ribbon').length, 1, 'an unlock is announced once');
    const expected = (30 + 5) + (45 + 5);
    assert.equal((await companion.get(S1)).points, expected);
    assert.equal((await companion.claimRewards(S1)).granted, 0, 'repeat claim grants nothing');
    assert.equal((await companion.get(S1)).points, expected, 'points never decrease; no inactivity penalty');
    assert.equal((await companion.get(S2)).points, 0, 'rewards are per student');
});

test('companion: persistence, appearance validation and server-side ownership of accessories', async () => {
    const { phase1, companion, clock } = setup();
    const initial = await companion.get(S1);
    assert.equal(initial.name, 'Mochi');
    assert.equal(initial.inventory.find(i => i.id === 'scarf-study').unlocked, true);
    await rejects(companion.update(S1, { expectedVersion: 0, equipped: { head: 'beanie-cozy' } }), 'MOCHI_WORLD_ITEM_LOCKED');
    await rejects(companion.update(S1, { expectedVersion: 0, equipped: { head: 'scarf-study' } }), 'MOCHI_WORLD_INVALID');
    await rejects(companion.update(S1, { expectedVersion: 0, equipped: { head: 'not-an-item' } }), 'MOCHI_WORLD_INVALID');
    await rejects(companion.update(S1, { expectedVersion: 0, appearance: { coat: 'rainbow' } }), 'MOCHI_WORLD_INVALID');
    await rejects(companion.update(S1, { expectedVersion: 0, name: '<script>' }), 'MOCHI_WORLD_INVALID');
    const named = await companion.update(S1, { expectedVersion: 0, name: '  Biscuit  ', appearance: { coat: 'black' },
        equipped: { neck: 'scarf-study' } });
    assert.deepEqual([named.name, named.appearance.coat, named.equipped.neck], ['Biscuit', 'black', 'scarf-study']);
    await rejects(companion.update(S1, { expectedVersion: 0, name: 'Stale' }), 'MOCHI_WORLD_COMPANION_CHANGED');
    // Earn 150+ points, then the beanie unlocks.
    for (let i = 0; i < 2; i += 1) await completeSession(phase1, clock, S1, 90);
    const claim = await companion.claimRewards(S1);
    assert.ok(claim.newlyUnlocked.some(item => item.id === 'beanie-cozy'));
    const equipped = await companion.update(S1, { expectedVersion: 1, equipped: { head: 'beanie-cozy' } });
    assert.equal(equipped.equipped.head, 'beanie-cozy');
    assert.equal((await companion.get(S2)).name, 'Mochi', 'other students are unaffected');
});

test('catalogue validation fails closed on inconsistent configuration', () => {
    assert.throws(() => loadCatalogue({ ...DEFAULT_CATALOGUE, items: [...DEFAULT_CATALOGUE.items, DEFAULT_CATALOGUE.items[0]] }));
    assert.throws(() => loadCatalogue({ ...DEFAULT_CATALOGUE, items: [{ id: 'x', slot: 'tail', name: 'X', unlock: { type: 'STARTER' } }] }));
    assert.throws(() => loadCatalogue({ ...DEFAULT_CATALOGUE, defaults: { name: 'M', appearance: { coat: 'rainbow' } } }));
    assert.equal(loadCatalogue().version, 1);
});

test('skins: locked coats need study points; the current coat can always be kept', async () => {
    const { phase1, companion, clock } = setup();
    const initial = await companion.get(S1);
    assert.equal(initial.skins.find(s => s.value === 'grey').unlocked, false);
    assert.equal(initial.skins.find(s => s.value === 'black').unlocked, true);
    await rejects(companion.update(S1, { expectedVersion: 0, appearance: { coat: 'grey' } }), 'MOCHI_WORLD_ITEM_LOCKED');
    await completeSession(phase1, clock, S1, 100); // 105 points
    const claim = await companion.claimRewards(S1);
    assert.ok(claim.newlyUnlocked.some(item => item.id === 'coat:grey' && item.slot === 'skin'));
    const grey = await companion.update(S1, { expectedVersion: 0, appearance: { coat: 'grey' } });
    assert.equal(grey.appearance.coat, 'grey');
    assert.equal(grey.progress.next.id, 'bookshelf-tall', 'next milestone is the cheapest locked reward');
    assert.equal(grey.progress.next.pointsToGo, 120 - 105);
});

test('food: milestones grant portions once; feeding uses exactly one owned portion', async () => {
    const { phase1, companion, clock } = setup();
    assert.ok((await companion.get(S1)).food.every(f => f.quantity === 0));
    await rejects(companion.feed(S1, { itemId: 'kibble-crunchy', expectedVersion: 0 }), 'MOCHI_WORLD_NO_FOOD');
    await completeSession(phase1, clock, S1, 30);   // 35 points: kibble only
    await completeSession(phase1, clock, S1, 70);   // 110 points: kibble + fish
    const claims = await Promise.all([companion.claimRewards(S1), companion.claimRewards(S1)]);
    assert.equal(claims.reduce((s, c) => s + c.granted, 0), 2, 'each milestone granted once');
    const qty = async () => Object.fromEntries((await companion.get(S1)).food.map(f => [f.id, f.quantity]));
    assert.deepEqual(await qty(), { 'kibble-crunchy': 2, 'fish-snack': 1, 'cake-strawberry': 0 });
    await rejects(companion.feed(S1, { itemId: 'cake-strawberry', expectedVersion: 0 }), 'MOCHI_WORLD_NO_FOOD');
    await rejects(companion.feed(S1, { itemId: 'pizza', expectedVersion: 0 }), 'MOCHI_WORLD_NOT_FOUND');
    // Two devices feeding the last fish at once: only one succeeds.
    const results = await Promise.allSettled([
        companion.feed(S1, { itemId: 'fish-snack', expectedVersion: 0 }),
        companion.feed(S1, { itemId: 'fish-snack', expectedVersion: 0 })]);
    assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
    const fed = await companion.get(S1);
    assert.deepEqual([fed.fed.times, fed.fed.lastItemId], [1, 'fish-snack']);
    assert.deepEqual(await qty(), { 'kibble-crunchy': 2, 'fish-snack': 0, 'cake-strawberry': 0 });
    await rejects(companion.feed(S1, { itemId: 'fish-snack', expectedVersion: fed.version }), 'MOCHI_WORLD_NO_FOOD');
    await companion.feed(S1, { itemId: 'kibble-crunchy', expectedVersion: fed.version });
    assert.equal((await qty())['kibble-crunchy'], 1);
    assert.equal((await companion.get(S2)).food[0].quantity, 0, 'inventory is per student');
    assert.equal((await companion.get(S1)).points, 110, 'feeding never spends points');
});
