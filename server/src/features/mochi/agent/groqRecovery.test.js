import test from 'node:test';
import assert from 'node:assert/strict';
import { createGroqProvider } from './groqProvider.js';

const config = { apiKey: 'fake-key', model: 'openai/gpt-oss-120b', limits: { REQUEST_TIMEOUT_MS: 1000 } };
const messages = [{ role: 'system', content: 'Original permissions' }, { role: 'user', content: 'Schedule' }];
const tools = [{ type: 'function', function: { name: 'get_my_schedule', parameters: { type: 'object', properties: {} } } }];
const fail = (code = 'tool_use_failed', status = 400) => ({ status, ok: false, json: async () => ({ error: { code, failed_generation: 'private' } }) });
const success = { status: 200, ok: true, json: async () => ({ choices: [{ message: { content: null, tool_calls: [{ id: 'call1', function: { name: 'get_my_schedule', arguments: '{}' } }] }, finish_reason: 'tool_calls' }] }) };

test('recovers once with unchanged authorized tools and original deadline', async () => {
    const requests = [];
    const provider = createGroqProvider(config, { fetchImpl: async (_, options) => { requests.push(options); return requests.length === 1 ? fail() : success; } });
    const result = await provider.complete({ messages, tools });
    assert.equal(requests.length, 2);
    const first = JSON.parse(requests[0].body), second = JSON.parse(requests[1].body);
    assert.deepEqual(second.tools, first.tools);
    assert.equal(second.tool_choice, 'auto');
    assert.equal(second.parallel_tool_calls, false);
    assert.equal(second.temperature, 0);
    assert.equal(second.reasoning_effort, 'medium');
    assert.equal(requests[0].signal, requests[1].signal);
    assert.ok(second.messages[0].content.startsWith(messages[0].content));
    assert.deepEqual(second.messages.slice(1), messages.slice(1));
    assert.equal(messages[0].content, 'Original permissions');
    assert.equal(result.toolCalls[0].name, 'get_my_schedule');
});

test('repeated tool failure stops after two requests and hides provider content', async () => {
    let calls = 0;
    const provider = createGroqProvider(config, { fetchImpl: async () => { calls++; return fail(); } });
    await assert.rejects(provider.complete({ messages, tools }), e => e.code === 'LLM_UNAVAILABLE' && !e.message.includes('private'));
    assert.equal(calls, 2);
});

for (const [name, code, status, suppliedTools] of [['unrelated 400', 'invalid_request_error', 400, tools], ['rate limit', 'tool_use_failed', 429, tools], ['server error', 'tool_use_failed', 500, tools], ['no tools', 'tool_use_failed', 400, []]]) {
    test(`does not retry ${name}`, async () => {
        let calls = 0;
        const provider = createGroqProvider(config, { fetchImpl: async () => { calls++; return fail(code, status); } });
        await assert.rejects(provider.complete({ messages, tools: suppliedTools }));
        assert.equal(calls, 1);
    });
}

test('does not retry after cancellation', async () => {
    const controller = new AbortController();
    let calls = 0;
    const provider = createGroqProvider(config, { fetchImpl: async () => { calls++; controller.abort(); return fail(); } });
    await assert.rejects(provider.complete({ messages, tools, signal: controller.signal }));
    assert.equal(calls, 1);
});


test('temporary rate limit recovers within configured budget without changing payload', async () => {
    let clock = 1000;
    const requests = [];
    const provider = createGroqProvider({ ...config, rateLimitRecoveryMs: 5000 }, {
        now: () => clock, sleep: async ms => { clock += ms; },
        fetchImpl: async (_, options) => {
            requests.push(options);
            return requests.length === 1 ? { ...fail('rate_limit', 429), headers: new Headers({ 'Retry-After': '1' }) } : success;
        },
    });
    await provider.complete({ messages, tools });
    assert.equal(requests.length, 2);
    assert.equal(requests[0].body, requests[1].body);
    assert.equal(requests[0].signal, requests[1].signal);
});

test('oversized quota wait remains a controlled rate-limit error', async () => {
    let calls = 0;
    const provider = createGroqProvider({ ...config, rateLimitRecoveryMs: 5000 }, {
        fetchImpl: async () => { calls++; return { ...fail('rate_limit', 429), headers: new Headers({ 'Retry-After': '60' }) }; },
    });
    await assert.rejects(provider.complete({ messages, tools }), e => e.code === 'RATE_LIMITED' && e.retryAfterSeconds === 60);
    assert.equal(calls, 1);
});

test('413 recovery reduces completion reservation but preserves evidence and tools', async () => {
    const requests = [];
    const provider = createGroqProvider(config, { fetchImpl: async (_, options) => {
        requests.push(JSON.parse(options.body)); return requests.length === 1 ? fail('other', 413) : success;
    } });
    await provider.complete({ messages, tools });
    assert.equal(requests.length, 2);
    assert.deepEqual(requests[1], { ...requests[0], max_completion_tokens: 768 });
});


test('413 recovery preserves current user request and tool-result chain', async () => {
    const requests = [];
    const history = Array.from({ length: 6 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: `history ${i}` }));
    const turn = [{ role: 'user', content: 'Current question' }, { role: 'assistant', content: null, tool_calls: [{ id: 'call1', type: 'function', function: { name: 'get_my_schedule', arguments: '{}' } }] }, { role: 'tool', tool_call_id: 'call1', content: 'Verified data' }];
    const provider = createGroqProvider(config, { fetchImpl: async (_, options) => {
        requests.push(JSON.parse(options.body)); return requests.length === 1 ? fail('other', 413) : success;
    } });
    await provider.complete({ messages: [messages[0], ...history, ...turn], tools, historyMessageCount: history.length });
    assert.deepEqual(requests[1].messages, [messages[0], ...history.slice(-2), ...turn]);
});
