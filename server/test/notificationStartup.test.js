import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

// Exercise the real startup function without evaluating dotenv, opening a session
// store, or starting index.js's automatic connection to the configured database.
const source = await readFile(new URL('../src/index.js', import.meta.url), 'utf8');
const startupSource = source.slice(
    source.indexOf('export async function startServer('),
    source.indexOf('export { app };'),
).replace('export async function', 'async function');

function startup(overrides = {}) {
    const calls = [];
    const context = {
        connectToDatabase: async () => { calls.push('connect'); },
        CourseOffering: { init: async () => { calls.push('course-indexes'); } },
        Notification: {
            init: async () => { calls.push('notification-init'); },
            createIndexes: async () => { calls.push('notification-indexes'); },
        },
        app: { listen: () => { calls.push('listen'); } },
        req91Config: null, req92Config: null,
        port: 5000,
        console: { error: (...args) => { calls.push(['error', ...args]); } },
        process: { env: {}, exit: code => { calls.push(['exit', code]); } },
        ...overrides,
    };
    return { calls, run: runInNewContext(`${startupSource}\nstartServer;`, context) };
}

test('startup waits for notification index creation before listening', async () => {
    let release;
    const gate = new Promise(resolve => { release = resolve; });
    const { calls, run } = startup({ Notification: {
        init: async () => {},
        createIndexes: async () => { calls.push('building-index'); await gate; calls.push('index-ready'); },
    } });
    const running = run();
    // Allow the connect/model-init awaits to reach the unresolved index build.
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(calls, ['connect', 'course-indexes', 'building-index']);
    release();
    await running;
    assert.deepEqual(calls, ['connect', 'course-indexes', 'building-index', 'index-ready', 'listen']);
});

test('startup explicitly creates required indexes even when model init does no index work', async () => {
    const { calls, run } = startup();
    await run();
    assert.deepEqual(calls, ['connect', 'course-indexes', 'notification-init', 'notification-indexes', 'listen']);
});

for (const step of ['init', 'createIndexes']) {
    test(`notification ${step} failure stops startup without listening`, async () => {
        const failure = new Error('Required notification index could not be created');
        failure.code = 11000;
        const { calls, run } = startup({ Notification: {
            init: async () => {},
            createIndexes: async () => {},
            [step]: async () => { throw failure; },
        } });
        await run();
        assert.equal(calls.includes('listen'), false);
        assert.deepEqual(calls.at(-2), ['error', 'Failed to start API:', failure.message]);
        assert.deepEqual(calls.at(-1), ['exit', 1]);
    });
}
