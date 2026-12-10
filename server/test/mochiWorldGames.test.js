import assert from 'node:assert/strict';
import test from 'node:test';
import { loadCatalogue, runtimeCatalogue, withCompanionSpecies, DEFAULT_CATALOGUE } from '../src/features/mochi-world/companion/catalog.js';
import { createRoomService } from '../src/features/mochi-world/room/service.js';
import { MochiWorldError } from '../src/features/mochi-world/service.js';
import { ANSWERS } from '../src/features/mochi-world/words/answers.js';
import { answerFor, evaluateGuess, isValidWord, letterStates } from '../src/features/mochi-world/words/puzzle.js';
import { createWordPuzzleService } from '../src/features/mochi-world/words/service.js';

const A = { id: 'u-a', studentId: '650000000000000000000001', actor: 'normal_student' };
const B = { id: 'u-b', studentId: '650000000000000000000002', actor: 'normal_student' };
const rejects = (promise, status, code) => assert.rejects(promise, e => e instanceof MochiWorldError && e.status === status && e.code === code);

// ---------- word puzzle rules ----------
test('words: duplicate letters are scored like the standard rules', () => {
    assert.deepEqual(evaluateGuess('crane', 'crane'), ['correct', 'correct', 'correct', 'correct', 'correct']);
    // One E in the answer: only the first misplaced E counts as present.
    assert.deepEqual(evaluateGuess('geese', 'those'), ['absent', 'absent', 'absent', 'correct', 'correct']);
    assert.deepEqual(evaluateGuess('eerie', 'crane'), ['absent', 'absent', 'present', 'absent', 'correct']);
    // An exact match takes priority over an earlier misplaced copy.
    assert.deepEqual(evaluateGuess('lolly', 'hello'), ['absent', 'present', 'correct', 'correct', 'absent']);
    assert.deepEqual(evaluateGuess('allee', 'apple'), ['correct', 'present', 'absent', 'absent', 'correct']);
    assert.deepEqual(evaluateGuess('xxxxx', 'apple'), Array(5).fill('absent'));
});

test('words: dictionary, answers and letter states', () => {
    assert.equal(isValidWord('crane'), true);
    assert.equal(isValidWord('zzzzz'), false);
    assert.ok(ANSWERS.length > 300 && ANSWERS.every(isValidWord));
    assert.equal(new Set(ANSWERS).size, ANSWERS.length);
    assert.deepEqual(letterStates([{ word: 'crane', result: ['absent', 'present', 'absent', 'absent', 'correct'] },
        { word: 'rider', result: ['correct', 'absent', 'absent', 'present', 'absent'] }]),
    { c: 'absent', r: 'correct', a: 'absent', n: 'absent', e: 'correct', i: 'absent', d: 'absent' });
});

test('words: one deterministic answer per Cairo day, no repeats within a rotation', () => {
    assert.equal(answerFor('2026-12-10'), answerFor('2026-12-10'));
    const seen = new Set();
    for (let day = 0; day < ANSWERS.length; day += 1) {
        const d = new Date(Date.UTC(2026, 0, 1) + day * 86_400_000).toISOString().slice(0, 10);
        seen.add(answerFor(d));
    }
    assert.equal(seen.size, ANSWERS.length);
});

function memoryPuzzleStore() {
    const rows = new Map();
    const key = (s, d) => `${s}:${d}`;
    return {
        rows,
        async getOrCreate(studentId, day) {
            if (!rows.has(key(studentId, day))) rows.set(key(studentId, day), { day, guesses: [], status: 'IN_PROGRESS', version: 0 });
            return structuredClone(rows.get(key(studentId, day)));
        },
        async appendGuess(studentId, day, version, guess, status) {
            const row = rows.get(key(studentId, day));
            if (!row || row.version !== version || row.status !== 'IN_PROGRESS') return null;
            row.guesses.push(guess);
            row.status = status;
            row.version += 1;
            return structuredClone(row);
        },
    };
}

test('words service: persisted progress, win, loss, finished and Cairo day rollover', async () => {
    const store = memoryPuzzleStore();
    // 21:30 UTC on 9 Dec is already 10 Dec in Cairo (UTC+2).
    let clock = new Date('2026-12-09T22:30:00Z');
    const words = createWordPuzzleService({ store, now: () => clock, answer: () => 'crane' });
    let view = await words.today(A);
    assert.equal(view.day, '2026-12-10');
    assert.equal(view.answer, null, 'answer hidden while playing');
    await rejects(words.guess(A, { guess: 'zzzzz' }), 422, 'MOCHI_WORLD_NOT_A_WORD');
    view = await words.guess(A, { guess: 'trace' });
    assert.deepEqual(view.guesses[0].result, ['absent', 'correct', 'correct', 'present', 'correct']);
    assert.equal((await words.today(A)).guesses.length, 1, 'progress persisted');
    assert.equal((await words.today(B)).guesses.length, 0, 'per student');
    view = await words.guess(A, { guess: 'crane' });
    assert.equal(view.status, 'WON');
    assert.equal(view.answer, 'crane');
    await rejects(words.guess(A, { guess: 'trace' }), 409, 'MOCHI_WORLD_PUZZLE_FINISHED');

    for (const g of ['trace', 'grace', 'brace', 'space', 'place']) await words.guess(B, { guess: g });
    view = await words.guess(B, { guess: 'peace' });
    assert.equal(view.status, 'LOST');
    assert.equal(view.guesses.length, 6);
    assert.equal(view.answer, 'crane');

    clock = new Date('2026-12-10T22:30:00Z');
    view = await words.today(A);
    assert.equal(view.day, '2026-12-11');
    assert.equal(view.status, 'IN_PROGRESS');
    assert.equal(view.guesses.length, 0);
    assert.ok(!('points' in view) && !('rewards' in view), 'no rewards in the puzzle');
});

test('words service: a stale turn from another tab is rejected', async () => {
    const store = memoryPuzzleStore();
    const words = createWordPuzzleService({ store, now: () => new Date('2026-12-10T10:00:00Z'), answer: () => 'crane' });
    const original = store.appendGuess;
    store.appendGuess = async () => null;
    await rejects(words.guess(A, { guess: 'trace' }), 409, 'MOCHI_WORLD_PUZZLE_CHANGED');
    store.appendGuess = original;
});

// ---------- build mode layout save ----------
function memoryRoomStore() {
    const rooms = new Map();
    return {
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
const roomFor = (points = 0) => createRoomService({ store: memoryRoomStore(), points: async () => ({ points }) });

test('build mode: whole layout saved atomically with ids preserved', async () => {
    const room = roomFor(150);
    let view = await room.place(A, { itemId: 'desk-study', x: 1, y: 1, expectedVersion: 0 });
    const deskId = view.items[0].placementId;
    view = await room.saveLayout(A, { expectedVersion: view.version, items: [
        { placementId: deskId, itemId: 'desk-study', x: 3, y: 2, rotation: 90 },
        { itemId: 'feeding-station', x: 1, y: 5 },
        { itemId: 'bookshelf-tall', x: 8, y: 1 },
    ] });
    assert.equal(view.items.length, 3);
    assert.deepEqual(view.items.find(p => p.placementId === deskId), { placementId: deskId, itemId: 'desk-study', x: 3, y: 2, rotation: 90 });
    assert.equal(view.furniture.find(f => f.id === 'feeding-station').interaction, 'feed');
    // Storing everything is allowed.
    view = await room.saveLayout(A, { expectedVersion: view.version, items: [] });
    assert.equal(view.items.length, 0);
});

test('build mode: locked, overlapping, walls, stale and forged entries are rejected', async () => {
    const room = roomFor(0);
    let view = await room.get(A);
    await rejects(room.saveLayout(A, { expectedVersion: 0, items: [{ itemId: 'bed-cozy', x: 1, y: 1 }] }), 403, 'MOCHI_WORLD_ITEM_LOCKED');
    await rejects(room.saveLayout(A, { expectedVersion: 0, items: [{ itemId: 'desk-study', x: 1, y: 1 }, { itemId: 'chair-cushion', x: 2, y: 1 }] }), 422, 'MOCHI_WORLD_OVERLAP');
    await rejects(room.saveLayout(A, { expectedVersion: 0, items: [{ itemId: 'desk-study', x: 0, y: 1 }] }), 422, 'MOCHI_WORLD_INVALID_PLACEMENT');
    await rejects(room.saveLayout(A, { expectedVersion: 0, items: [{ itemId: 'desk-study', x: 1, y: 1 }, { itemId: 'desk-study', x: 4, y: 4 }] }), 422, 'MOCHI_WORLD_ITEM_ALREADY_PLACED');
    await rejects(room.saveLayout(A, { expectedVersion: 0, items: [{ placementId: 'aaaaaaaaaaaaaaaa', itemId: 'desk-study', x: 1, y: 1 }] }), 404, 'MOCHI_WORLD_NOT_FOUND');
    view = await room.saveLayout(A, { expectedVersion: 0, items: [{ itemId: 'desk-study', x: 1, y: 1 }] });
    await rejects(room.saveLayout(A, { expectedVersion: 0, items: [] }), 409, 'MOCHI_WORLD_ROOM_CHANGED');
    assert.equal(view.version, 1);
});

// ---------- proposed species (flagged off) ----------
test('species: off by default; when enabled duck 180 and puppy 350 use the unlock ledger', () => {
    const base = runtimeCatalogue({});
    assert.equal(base.appearance.species, undefined, 'not exposed without the flag');
    const on = runtimeCatalogue({ MOCHI_WORLD_EXTRA_COMPANIONS: 'true' });
    assert.deepEqual(on.appearance.species, ['cat', 'duck', 'puppy']);
    assert.equal(on.appearanceUnlocks.species.duck.points, 180);
    assert.equal(on.appearanceUnlocks.species.puppy.points, 350);
    assert.equal(on.defaults.appearance.species, 'cat');
    assert.deepEqual(on.points, DEFAULT_CATALOGUE.points, 'study points unchanged');
    assert.doesNotThrow(() => loadCatalogue(withCompanionSpecies()));
});
