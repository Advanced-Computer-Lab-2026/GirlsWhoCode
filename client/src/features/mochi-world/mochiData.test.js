import assert from 'node:assert/strict';
import test from 'node:test';
import { resetRevalidatingResources } from '../advising-directory/useDirectoryResource.js';
import { fetchMochi, invalidateMochi, peekMochi, rememberMochi } from './mochiCache.js';

const ALICE = 'alice|student';
const BOB = 'bob|student';
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };

test('a loaded value is kept for its own account only', async () => {
    resetRevalidatingResources();
    await fetchMochi(ALICE, 'companion', async () => ({ name: 'Mochi' }));
    assert.deepEqual(peekMochi(ALICE, 'companion'), { name: 'Mochi' });
    assert.equal(peekMochi(BOB, 'companion'), undefined);
    assert.equal(peekMochi(null, 'companion'), undefined);
});

test('logout or an account change clears every kept value', async () => {
    resetRevalidatingResources();
    await fetchMochi(ALICE, 'goals', async () => [{ id: 1 }]);
    resetRevalidatingResources();
    assert.equal(peekMochi(ALICE, 'goals'), undefined);
});

test('concurrent loads of one resource share one request; fresh values are reused', async () => {
    resetRevalidatingResources();
    let calls = 0;
    const load = async () => { calls += 1; return { calls }; };
    const [a, b] = await Promise.all([fetchMochi(ALICE, 'room', load), fetchMochi(ALICE, 'room', load)]);
    assert.equal(calls, 1);
    assert.equal(a, b);
    await fetchMochi(ALICE, 'room', load);
    assert.equal(calls, 1, 'a fresh copy is not requested again');
    await fetchMochi(ALICE, 'room', load, { force: true });
    assert.equal(calls, 2, 'a forced check always asks the server');
});

test('the focus session is never treated as fresh', async () => {
    resetRevalidatingResources();
    let calls = 0;
    const load = async () => { calls += 1; return { session: null, receivedAt: Date.now() }; };
    await fetchMochi(ALICE, 'session', load);
    await fetchMochi(ALICE, 'session', load);
    assert.equal(calls, 2);
});

test('invalidating after a mutation drops the kept copy', async () => {
    resetRevalidatingResources();
    await fetchMochi(ALICE, 'planner', async () => ({ plan: [] }));
    invalidateMochi(ALICE, 'planner', 'journal');
    assert.equal(peekMochi(ALICE, 'planner'), undefined);
});

test('a confirmed value is not overwritten by an older request still loading', async () => {
    resetRevalidatingResources();
    const slow = deferred();
    const pending = fetchMochi(ALICE, 'word', () => slow.promise);
    rememberMochi(ALICE, 'word', { guesses: ['crane'] });
    slow.resolve({ guesses: [] });
    await assert.rejects(pending, error => error.name === 'AbortError');
    assert.deepEqual(peekMochi(ALICE, 'word'), { guesses: ['crane'] });
});

test('a response that started before logout is discarded', async () => {
    resetRevalidatingResources();
    const slow = deferred();
    const pending = fetchMochi(ALICE, 'companion', () => slow.promise);
    resetRevalidatingResources();
    slow.resolve({ name: 'Old account' });
    await assert.rejects(pending);
    assert.equal(peekMochi(ALICE, 'companion'), undefined);
});
