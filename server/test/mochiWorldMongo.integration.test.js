import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import mongoose from 'mongoose';
import { createMochiWorldService } from '../src/features/mochi-world/service.js';
import { createMongoStore } from '../src/features/mochi-world/store.js';
import { FocusSession, StudyMilestone } from '../src/features/mochi-world/models.js';
import { createClock, createFakeAcademic } from './helpers/mochiWorldMemoryStore.js';

// Runs ONLY against a disposable loopback MongoDB given explicitly in
// MOCHI_WORLD_TEST_MONGO_URI (never .env / MONGO_URI). A random database is
// created and dropped. Skipped by default.
const uri = process.env.MOCHI_WORLD_TEST_MONGO_URI ?? '';
const loopback = /^mongodb:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(uri);

export async function withDisposableDatabase(t, prefix) {
    const dbName = `${prefix}_${randomUUID().replaceAll('-', '')}`;
    await mongoose.connect(uri, { dbName, serverSelectionTimeoutMS: 3000 });
    assert.equal(mongoose.connection.name, dbName);
    t.after(async () => {
        // Let every model's background index build finish so none recreates the database after the drop.
        await Promise.all(Object.values(mongoose.models).map(model => model.init().catch(() => {})));
        await mongoose.connection.dropDatabase();
        await mongoose.disconnect();
    });
}

const S1 = { id: '100000000000000000000001', studentId: '200000000000000000000001', actor: 'normal_student' };
const C1 = 'c00000000000000000000001';

test('Phase 1 MongoDB store: unique indexes and atomic updates', { skip: !loopback && 'set MOCHI_WORLD_TEST_MONGO_URI to a disposable loopback MongoDB' }, async t => {
    await withDisposableDatabase(t, 'mochi_world_p1');
    const clock = createClock('2026-12-09T08:00:00Z');
    const service = createMochiWorldService({ store: createMongoStore(), clock,
        academic: createFakeAcademic({ courses: [{ courseOfferingId: C1, code: 'CSEN 701', name: 'E', creditHours: 4 }] }) });

    // Concurrent starts with distinct request ids: exactly one open session.
    const starts = await Promise.allSettled(Array.from({ length: 8 }, (_, i) =>
        service.startSession(S1, { requestId: `concurrent-${i}-xx`, plannedMinutes: 30 })));
    assert.equal(starts.filter(r => r.status === 'fulfilled').length, 1);
    assert.ok(starts.filter(r => r.status === 'rejected').every(r => r.reason.code === 'MOCHI_WORLD_SESSION_ACTIVE'));
    assert.equal(await FocusSession.countDocuments({ openLock: { $exists: true } }), 1);
    const indexes = await FocusSession.collection.indexes();
    assert.ok(indexes.some(ix => ix.key.openLock === 1 && ix.unique));

    // Concurrent duplicate pauses: compare-and-set lets exactly one through.
    const { session } = starts.find(r => r.status === 'fulfilled').value;
    clock.advance(5);
    const pauses = await Promise.allSettled([0, 1, 2].map(() =>
        service.actOnSession(S1, session.id, 'pause', { expectedVersion: 0 })));
    assert.equal(pauses.filter(r => r.status === 'fulfilled').length, 1);
    clock.advance(1);
    await service.actOnSession(S1, session.id, 'resume', { expectedVersion: 1 });
    clock.advance(26);
    const completes = await Promise.all([0, 1, 2].map(() =>
        service.actOnSession(S1, session.id, 'complete', { expectedVersion: 2 })));
    assert.ok(completes.every(r => r.session.state === 'COMPLETED' && r.session.creditedFocusMinutes === 30));
    assert.equal(await StudyMilestone.countDocuments({}), 1);
    assert.equal(await FocusSession.countDocuments({ openLock: { $exists: true } }), 0);

    // Duplicate start request id (idempotent replay) after close.
    const winner = starts.findIndex(r => r.status === 'fulfilled');
    const replay = await service.startSession(S1, { requestId: `concurrent-${winner}-xx`, plannedMinutes: 30 });
    assert.equal(replay.session.id, session.id);
    assert.ok(replay.replayed);

    // Same-millisecond ties paginate without loss using the compound cursor.
    for (let i = 0; i < 4; i += 1) {
        clock.set('2026-12-09T09:00:00Z');
        const s = await service.startSession(S1, { requestId: `tie-${i}-xxxxx`, plannedMinutes: 20 });
        clock.set('2026-12-09T09:20:00Z');
        await service.actOnSession(S1, s.session.id, 'complete', { expectedVersion: 0 });
    }
    const ids = [];
    let cursor;
    do {
        const page = await service.history(S1, { cursor, limit: 2 });
        ids.push(...page.sessions.map(s => s.id));
        cursor = page.nextCursor ?? undefined;
    } while (cursor);
    assert.equal(new Set(ids).size, 5);

    // Suggestion keys are unique per student.
    await service.dismissSuggestion(S1, { suggestionKey: 'a'.repeat(24), date: '2026-12-10', startMinute: 600, endMinute: 645 });
    assert.equal((await service.dismissSuggestion(S1, { suggestionKey: 'a'.repeat(24), date: '2026-12-10',
        startMinute: 600, endMinute: 645 })).alreadyHandled, true);
});

test('Phase 2 MongoDB store: concurrent reward claims grant once; one companion per student', { skip: !loopback && 'set MOCHI_WORLD_TEST_MONGO_URI to a disposable loopback MongoDB' }, async t => {
    const { createCompanionService } = await import('../src/features/mochi-world/companion/service.js');
    const { createCompanionStore } = await import('../src/features/mochi-world/companion/store.js');
    const { Companion, RewardGrant } = await import('../src/features/mochi-world/companion/models.js');
    await withDisposableDatabase(t, 'mochi_world_p2');
    const clock = createClock('2026-12-09T08:00:00Z');
    const service = createMochiWorldService({ store: createMongoStore(), clock, academic: createFakeAcademic() });
    const companion = createCompanionService({ store: createCompanionStore(), clock });

    const profiles = await Promise.all(Array.from({ length: 6 }, () => companion.get(S1)));
    assert.ok(profiles.every(p => p.name === 'Mochi'));
    assert.equal(await Companion.countDocuments({}), 1);

    const complete = async i => {
        const { session } = await service.startSession(S1, { requestId: `reward-session-${i}`, plannedMinutes: 30 });
        clock.advance(30);
        await service.actOnSession(S1, session.id, 'complete', { expectedVersion: 0 });
    };
    for (let i = 0; i < 3; i += 1) await complete(i);
    // All three milestones claimed by 8 concurrent requests: food tiers must not depend on who wins.
    const claims = await Promise.all(Array.from({ length: 8 }, () => companion.claimRewards(S1)));
    assert.equal(claims.reduce((sum, c) => sum + c.granted, 0), 3);
    assert.deepEqual(claims.flatMap(c => c.foodGained).reduce((acc, f) => ({ ...acc, [f.id]: (acc[f.id] ?? 0) + f.quantity }), {}),
        { 'kibble-crunchy': 3, 'fish-snack': 1 }, 'food reported exactly once in total');
    assert.equal(await RewardGrant.countDocuments({}), 3);
    assert.equal((await companion.get(S1)).points, 3 * (30 + 5));
    assert.equal(await StudyMilestone.countDocuments({ consumedAt: null }), 0);

    const updated = await companion.update(S1, { expectedVersion: 0, name: 'Biscuit', equipped: { neck: 'scarf-study' } });
    const racing = await Promise.allSettled([1, 2, 3].map(() =>
        companion.update(S1, { expectedVersion: updated.version, appearance: { coat: 'black' } })));
    assert.equal(racing.filter(r => r.status === 'fulfilled').length, 1, 'versioned companion updates are atomic');

    // Food: 3 milestones at 35/70/105 points -> 3 kibble, 1 fish (unlocked at 100).
    const fed = await companion.get(S1);
    assert.deepEqual(fed.food.map(f => f.quantity), [3, 1, 0]);
    const feeds = await Promise.allSettled([1, 2, 3].map(() =>
        companion.feed(S1, { itemId: 'fish-snack', expectedVersion: fed.version })));
    assert.equal(feeds.filter(r => r.status === 'fulfilled').length, 1, 'one portion is eaten once across devices');
    const after = await companion.get(S1);
    assert.deepEqual([after.food[1].quantity, after.fed.times], [0, 1]);
    await assert.rejects(companion.feed(S1, { itemId: 'fish-snack', expectedVersion: after.version }), e => e.code === 'MOCHI_WORLD_NO_FOOD');
    // Skin unlocked at 100 points persists.
    assert.equal((await companion.update(S1, { expectedVersion: after.version, appearance: { coat: 'grey' } })).appearance.coat, 'grey');
});
test('Phase 3 MongoDB store: study materials are owner-scoped and outputs persist', { skip: !loopback && 'set MOCHI_WORLD_TEST_MONGO_URI to a disposable loopback MongoDB' }, async t => {
    const { createLibraryService } = await import('../src/features/mochi-world/library/service.js');
    const { StudyGeneration, StudyMaterial } = await import('../src/features/mochi-world/library/models.js');
    await withDisposableDatabase(t, 'mochi_world_p3');
    const S2 = { id: '100000000000000000000002', studentId: '200000000000000000000002', actor: 'normal_student' };
    const text = 'Deadlock requires mutual exclusion, hold and wait, no preemption and circular wait. '.repeat(4);
    const reply = JSON.stringify({ insufficientMaterial: false, overview: 'Deadlock conditions.',
        keyPoints: [{ point: 'Four conditions are required.', sourceQuote: 'mutual exclusion, hold and wait' }] });
    const library = createLibraryService({ academic: createFakeAcademic({ courses: [{ courseOfferingId: C1, code: 'CSEN 602', name: 'OS', creditHours: 4 }] }),
        providerFactory: () => ({ complete: async () => ({ content: reply, model: 'fake' }) }) });
    const created = await library.create(S1, { title: 'Deadlock', courseOfferingId: C1, sourceType: 'PASTE', text });
    assert.equal(created.courseCode, 'CSEN 602');
    await assert.rejects(library.get(S2, created.id), { code: 'MOCHI_WORLD_NOT_FOUND' });
    await assert.rejects(library.rename(S2, created.id, 'x'), { code: 'MOCHI_WORLD_NOT_FOUND' });
    await assert.rejects(library.remove(S2, created.id), { code: 'MOCHI_WORLD_NOT_FOUND' });
    const generated = await library.generate(S1, created.id, 'SUMMARY');
    assert.equal(generated.outputs.summary.keyPoints.length, 1);
    const listed = await library.list(S1);
    assert.deepEqual(listed[0].generated, { SUMMARY: true, FLASHCARDS: false, QUESTIONS: false });
    assert.equal(listed[0].sourceText, undefined, 'list does not return full text');
    assert.equal((await library.rename(S1, created.id, 'Deadlock basics')).title, 'Deadlock basics');
    assert.equal(await StudyGeneration.countDocuments({ status: 'SUCCEEDED' }), 1);
    await library.remove(S1, created.id);
    assert.equal(await StudyMaterial.countDocuments(), 0);
    assert.equal(await StudyGeneration.countDocuments(), 0, 'generation log removed with the material');
});

test('Personal room MongoDB store: one room per student; concurrent devices cannot duplicate an item', { skip: !loopback && 'set MOCHI_WORLD_TEST_MONGO_URI to a disposable loopback MongoDB' }, async t => {
    const { createRoomService } = await import('../src/features/mochi-world/room/service.js');
    const { StudentRoom } = await import('../src/features/mochi-world/room/store.js');
    await withDisposableDatabase(t, 'mochi_world_room');
    const room = createRoomService({ points: async () => ({ points: 0 }) });
    await Promise.all(Array.from({ length: 6 }, () => room.get(S1)));
    assert.equal(await StudentRoom.countDocuments(), 1, 'concurrent first visits create one room');
    const attempts = await Promise.allSettled(Array.from({ length: 6 }, (_, i) =>
        room.place(S1, { itemId: 'desk-study', x: 1 + (i % 3), y: 1 + Math.floor(i / 3), expectedVersion: 0 })));
    assert.equal(attempts.filter(r => r.status === 'fulfilled').length, 1);
    const stored = await StudentRoom.findOne().lean();
    assert.equal(stored.items.length, 1);
    assert.equal(stored.version, 1);
    await assert.rejects(room.place(S1, { itemId: 'bed-cozy', x: 4, y: 4, expectedVersion: 1 }), { code: 'MOCHI_WORLD_ITEM_LOCKED' });
});
