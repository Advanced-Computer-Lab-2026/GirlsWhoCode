import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import {
    revalidatingIdentity,
    revalidatingKey,
    fetchRevalidatingResource,
    peekRevalidatingResource,
    rememberRevalidatingResource,
    invalidateRevalidatingResource,
    updateRevalidatingResource,
    resetRevalidatingResources,
} from '../src/features/advising-directory/useDirectoryResource.js';

const alice = 'alice|ADVISING_STUDENT';
const bob = 'bob|ADVISING_STUDENT';

const keyFor = (identity = alice, params = null) =>
    revalidatingKey(identity, 'records', params);

beforeEach(() => resetRevalidatingResources());

test('identities distinguish accounts and roles', () => {
    assert.notEqual(
        revalidatingIdentity({ id: '1', role: 'ADVISOR' }),
        revalidatingIdentity({ id: '1', role: 'COORDINATOR' })
    );
    assert.notEqual(keyFor(alice), keyFor(bob));
    assert.notEqual(keyFor(alice, 1), keyFor(alice, 2));
});

test('anonymous requests cannot use shared cache', () => {
    assert.equal(revalidatingKey(null, 'records'), null);
    assert.throws(
        () => fetchRevalidatingResource(null, async () => 1),
        TypeError
    );
});

test('confirmed values remain isolated by account', () => {
    rememberRevalidatingResource(keyFor(alice), 'Alice');
    rememberRevalidatingResource(keyFor(bob), 'Bob');

    assert.equal(peekRevalidatingResource(keyFor(alice)).value, 'Alice');
    assert.equal(peekRevalidatingResource(keyFor(bob)).value, 'Bob');
});

test('identical concurrent requests share one network call', async () => {
    let calls = 0;
    const load = async () => ++calls;

    const a = fetchRevalidatingResource(keyFor(), load);
    const b = fetchRevalidatingResource(keyFor(), load);

    assert.equal(a.promise, b.promise);
    assert.equal(await a.promise, 1);
    assert.equal(await b.promise, 1);
    assert.equal(calls, 1);

    a.release();
    b.release();
});

test('reset prevents an old account response repopulating cache', async () => {
    let finish;
    const old = fetchRevalidatingResource(
        keyFor(), () => new Promise(resolve => { finish = resolve; })
    );

    await Promise.resolve();
    const rejected = assert.rejects(old.promise, { name: 'AbortError' });

    resetRevalidatingResources();
    finish('old private data');

    await rejected;
    assert.equal(peekRevalidatingResource(keyFor()), null);
    old.release();
});

test('invalidation prevents obsolete responses restoring old data', async () => {
    let finish;

    const old = fetchRevalidatingResource(
        keyFor(), () => new Promise(resolve => { finish = resolve; })
    );

    await Promise.resolve();
    const rejected = assert.rejects(old.promise, { name: 'AbortError' });

    invalidateRevalidatingResource(alice, 'records');

    const fresh = fetchRevalidatingResource(keyFor(), async () => 'fresh');
    await fresh.promise;

    finish('obsolete');
    await rejected;

    assert.equal(peekRevalidatingResource(keyFor()).value, 'fresh');
    old.release();
    fresh.release();
});

test('confirmed updates cannot be overwritten by older reads', async () => {
    rememberRevalidatingResource(keyFor(), 'initial');

    let finish;
    const old = fetchRevalidatingResource(
        keyFor(), () => new Promise(resolve => { finish = resolve; })
    );

    await Promise.resolve();
    const rejected = assert.rejects(old.promise, { name: 'AbortError' });

    updateRevalidatingResource(alice, 'records', () => 'confirmed');

    finish('obsolete');
    await rejected;

    assert.equal(peekRevalidatingResource(keyFor()).value, 'confirmed');
    old.release();
});

test('request survives until its last subscriber releases it', async () => {
    let signal;
    let finish;

    const load = s => {
        signal = s;
        return new Promise(resolve => { finish = resolve; });
    };

    const a = fetchRevalidatingResource(keyFor(), load);
    const b = fetchRevalidatingResource(keyFor(), load);

    await Promise.resolve();

    a.release();
    await Promise.resolve();
    assert.equal(signal.aborted, false);

    const rejected = assert.rejects(b.promise, { name: 'AbortError' });

    b.release();
    await Promise.resolve();
    assert.equal(signal.aborted, true);

    finish('late response');
    await rejected;

    assert.equal(peekRevalidatingResource(keyFor()), null);
});

test('invalidation does not affect another account', () => {
    rememberRevalidatingResource(keyFor(alice), 'Alice');
    rememberRevalidatingResource(keyFor(bob), 'Bob');

    invalidateRevalidatingResource(alice, 'records');

    assert.equal(peekRevalidatingResource(keyFor(alice)), null);
    assert.equal(peekRevalidatingResource(keyFor(bob)).value, 'Bob');
});

test('cache is bounded to 48 entries', () => {
    for (let i = 0; i < 49; i++) {
        rememberRevalidatingResource(keyFor(alice, i), i);
    }

    assert.equal(peekRevalidatingResource(keyFor(alice, 0)), null);
    assert.equal(peekRevalidatingResource(keyFor(alice, 48)).value, 48);
});

test('cached values become stale and eventually expire', (t) => {
    let now = Date.now();
    t.mock.method(Date, 'now', () => now);

    rememberRevalidatingResource(keyFor(), 'saved');

    assert.equal(peekRevalidatingResource(keyFor()).stale, false);

    now += 61_000;
    assert.equal(peekRevalidatingResource(keyFor()).stale, true);

    now += 240_000;
    assert.equal(peekRevalidatingResource(keyFor()), null);
});
