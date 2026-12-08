import test from 'node:test';
import assert from 'node:assert/strict';
import { createMochiRateLimiter } from './rateLimiter.js';

test('rate limit is per user/window, responds with retry-after and forwards storage failures', async () => {
    let time = 1000;
    const buckets = new Map();
    const model = { async updateOne(filter, change, options) {
        assert.equal(options.upsert, true);
        const count = buckets.get(filter._id) ?? 0;
        if (count >= filter.count.$lt) throw Object.assign(new Error('unique bucket'), { code: 11000 });
        buckets.set(filter._id, count + change.$inc.count);
    } };
    const limiter = createMochiRateLimiter({ model, now: () => time, limit: 2 });
    const run = async id => {
        const response = { set(k,v) { this[k] = v; }, status(s) { this.statusCode=s; return this; }, json(body) { this.body=body; } };
        await limiter({ user: { id } }, response, error => { response.next = error ?? true; });
        return response;
    };
    assert.equal((await run('a')).next, true);
    assert.equal((await run('a')).next, true);
    const limited = await run('a');
    assert.equal(limited.statusCode, 429);
    assert.equal(limited['Retry-After'], '59');
    assert.equal((await run('b')).next, true);
    time = 61000;
    assert.equal((await run('a')).next, true);
    const failure = new Error('unavailable');
    let observed;
    await createMochiRateLimiter({ model: { updateOne: async () => { throw failure; } } })({ user: { id:'x' } }, {}, e => { observed=e; });
    assert.equal(observed, failure);
});
