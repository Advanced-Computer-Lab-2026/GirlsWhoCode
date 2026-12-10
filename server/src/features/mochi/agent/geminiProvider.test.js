import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGeminiProvider } from './geminiProvider.js';
const config = { model: 'gemini-3.5-flash-lite', apiKey: 'fake-key', limits: { REQUEST_TIMEOUT_MS: 1000 } };
const tools = [{ type: 'function', function: { name: 'resolve_academic_term', description: 'Resolve term', parameters: { type: 'object', properties: {}, additionalProperties: false } } }];
const initial = [{ role: 'system', content: 'Use authorized tools.' }, { role: 'user', content: 'Current term?' }];
const json = (body, status = 200) => new Response(JSON.stringify(body), { status });
test('native function round trip retains IDs and thought signatures', async () => {
    const model = { role: 'model', parts: [{ functionCall: { name: 'resolve_academic_term', args: {}, id: 'call_1' }, thoughtSignature: 'opaque-signature' }] };
    let count = 0;
    const provider = createGeminiProvider(config, { fetchImpl: async (url, options) => {
        assert.match(url, /gemini-3\.5-flash-lite:generateContent$/);
        assert.equal(options.headers['x-goog-api-key'], 'fake-key');
        const body = JSON.parse(options.body);
        assert.deepEqual(body.tools[0].functionDeclarations[0].parametersJsonSchema, tools[0].function.parameters);
        if (++count === 1) {
            assert.equal(body.toolConfig.functionCallingConfig.mode, 'ANY');
            return json({ candidates: [{ content: model, finishReason: 'STOP' }] });
        }
        assert.equal(body.toolConfig.functionCallingConfig.mode, 'AUTO');
        assert.deepEqual(body.contents[1], model);
        assert.deepEqual(body.contents[2].parts[0].functionResponse, { name: 'resolve_academic_term', id: 'call_1', response: { success: true, data: { term: 'Winter' } } });
        return json({ candidates: [{ content: { role: 'model', parts: [{ text: 'private', thought: true }, { text: 'Winter' }] }, finishReason: 'STOP' }], usageMetadata: { promptTokenCount: 20, candidatesTokenCount: 3, thoughtsTokenCount: 2, totalTokenCount: 25 } });
    } });
    const first = await provider.complete({ messages: initial, tools, toolChoice: 'required' });
    assert.equal(first.finishReason, 'tool_calls');
    assert.deepEqual(first.toolCalls, [{ id: 'call_1', name: 'resolve_academic_term', arguments: '{}' }]);
    const final = await provider.complete({ messages: [...initial, { role: 'assistant', content: null, geminiContent: first.geminiContent, tool_calls: [{ id: 'call_1', type: 'function', function: { name: 'resolve_academic_term', arguments: '{}' } }] }, { role: 'tool', tool_call_id: 'call_1', content: '{"success":true,"data":{"term":"Winter"}}' }], tools });
    assert.equal(final.content, 'Winter');
    assert.equal(final.finishReason, 'stop');
    assert.deepEqual(final.usage, { inputTokens: 20, outputTokens: 5, totalTokens: 25 });
});
test('quota cooldown is shared and provider bodies are not exposed', async () => {
    let calls = 0;
    const state = { until: 0 };
    const provider = createGeminiProvider(config, { rateLimitState: state, now: () => 1000, fetchImpl: async () => { calls++; return json({ error: { message: 'sensitive', details: [{ '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: '12.5s' }] } }, 429); } });
    for (let i = 0; i < 2; i++) await assert.rejects(provider.complete({ messages: initial }), e => e.code === 'RATE_LIMITED' && e.retryAfterSeconds === 13 && !e.message.includes('sensitive'));
    assert.equal(calls, 1);
});
test('HTTP 413 is normalized for the existing evidence-safe fallback', async () => {
    const provider = createGeminiProvider(config, { fetchImpl: async () => json({}, 413) });
    await assert.rejects(provider.complete({ messages: initial }), e => e.payloadTooLarge === true);
});

test('a transient provider failure is retried once without replaying a tool', async () => {
    let calls = 0;
    const provider = createGeminiProvider(config, { fetchImpl: async () => {
        if (++calls === 1) return new Response('temporary gateway error', { status: 503 });
        return json({ candidates: [{ content: { role: 'model', parts: [{ text: 'Ready' }] }, finishReason: 'STOP' }] });
    } });
    assert.equal((await provider.complete({ messages: initial })).content, 'Ready');
    assert.equal(calls, 2);
});
test('parallel calls are retried before any tool is executed and usage includes both responses', async () => {
    let calls = 0;
    const part = { functionCall: { name: 'resolve_academic_term', args: {}, id: 'one' }, thoughtSignature: 'opaque' };
    const provider = createGeminiProvider(config, { fetchImpl: async (_url, options) => {
        const parts = ++calls === 1 ? [part, { functionCall: { name: 'resolve_academic_term', args: {}, id: 'two' } }] : [part];
        if (calls === 2) assert.match(JSON.stringify(JSON.parse(options.body).systemInstruction), /Do not issue parallel calls/);
        return json({ candidates: [{ content: { role: 'model', parts }, finishReason: 'STOP' }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 2, totalTokenCount: 12 } });
    } });
    const result = await provider.complete({ messages: initial, tools });
    assert.equal(result.toolCalls.length, 1);
    assert.equal(result.geminiContent.parts[0].thoughtSignature, 'opaque');
    assert.equal(result.usage.totalTokens, 24);
});
test('non-JSON quota errors retain retry header and are never retried', async () => {
    let calls = 0;
    const provider = createGeminiProvider(config, { fetchImpl: async () => { calls++; return new Response('quota', { status: 429, headers: { 'retry-after': '5' } }); } });
    await assert.rejects(provider.complete({ messages: initial }), error => error.code === 'RATE_LIMITED' && error.retryAfterSeconds === 5);
    assert.equal(calls, 1);
});

test('transient network failure retries only once before tool execution', async () => {
    let attempts = 0;
    const provider = createGeminiProvider(config, { fetchImpl: async () => {
        if (++attempts === 1) throw new TypeError('fetch failed');
        return json({ candidates: [{ content: { role: 'model', parts: [{ text: 'Ready' }] }, finishReason: 'STOP' }] });
    } });
    assert.equal((await provider.complete({ messages: initial })).content, 'Ready');
    assert.equal(attempts, 2);
});
