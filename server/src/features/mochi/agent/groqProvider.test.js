
import test from 'node:test';
import assert from 'node:assert/strict';

import {
    createGroqProvider,
    LLMProviderError,
    parseRetryAfter,
} from './groqProvider.js';

import {
    createLLMProvider,
} from './providerFactory.js';

import {
    getMochiConfig,
    assertMochiConfigured,
} from '../config.js';

const config = {
    enabled: true,
    provider: 'groq',
    model: 'openai/gpt-oss-120b',
    apiKey: 'test-api-key',
    limits: {
        REQUEST_TIMEOUT_MS: 1000,
    },
};

const messages = [
    {
        role: 'user',
        content: 'Hello Mochi',
    },
];

function mockResponse(status, data = {}) {
    return {
        status,
        ok: status >= 200 && status < 300,
        json: async () => data,
    };
}

function successfulResponse(message) {
    return {
        model: config.model,
        choices: [
            {
                message,
                finish_reason: message.tool_calls
                    ? 'tool_calls'
                    : 'stop',
            },
        ],
        usage: {
            prompt_tokens: 100,
            completion_tokens: 20,
            total_tokens: 120,
        },
    };
}

// ========================================
// CONFIGURATION TESTS
// ========================================

test('Mochi is disabled by default', () => {
    const result = getMochiConfig({});

    assert.equal(result.enabled, false);
});

test('Groq is the default provider', () => {
    const result = getMochiConfig({});

    assert.equal(result.provider, 'groq');
    assert.equal(
        result.model,
        'openai/gpt-oss-120b'
    );
});

test('supports custom model configuration', () => {
    const result = getMochiConfig({
        MOCHI_PROVIDER: 'groq',
        MOCHI_MODEL: 'openai/gpt-oss-20b',
    });

    assert.equal(
        result.model,
        'openai/gpt-oss-20b'
    );
});

test('rejects unsupported provider configuration', () => {
    assert.throws(() => {
        getMochiConfig({
            MOCHI_PROVIDER: 'unknown',
        });
    });
});

test('rejects disabled configuration', () => {
    assert.throws(() => {
        assertMochiConfigured({
            ...config,
            enabled: false,
        });
    });
});

test('rejects missing API key', () => {
    assert.throws(() => {
        assertMochiConfigured({
            ...config,
            apiKey: null,
        });
    });
});

test('rejects missing model', () => {
    assert.throws(() => {
        assertMochiConfigured({
            ...config,
            model: null,
        });
    });
});

test('selects Gemini credentials when configured', () => {
    const result = getMochiConfig({
        MOCHI_ENABLED: 'true',
        MOCHI_PROVIDER: 'gemini',
        MOCHI_MODEL: 'test-gemini-model',
        GEMINI_API_KEY: 'test-gemini-key',
        GROQ_API_KEY: 'test-groq-key',
    });

    assert.equal(result.provider, 'gemini');
    assert.equal(result.apiKey, 'test-gemini-key');
});

// ========================================
// PROVIDER FACTORY TESTS
// ========================================

test('provider factory creates Groq adapter', () => {
    const provider = createLLMProvider(config);

    assert.equal(provider.name, 'groq');
    assert.equal(
        typeof provider.complete,
        'function'
    );
});

test('Gemini adapter reports not implemented', () => {
    assert.throws(
        () => createLLMProvider({
            ...config,
            provider: 'gemini',
        }),
        LLMProviderError
    );
});

// ========================================
// SUCCESSFUL RESPONSE TESTS
// ========================================

test('normalizes successful text response', async () => {
    const provider = createGroqProvider(config, {
        fetchImpl: async () => mockResponse(
            200,
            successfulResponse({
                content: 'Hello student!',
            })
        ),
    });

    const result = await provider.complete({
        messages,
    });

    assert.equal(result.content, 'Hello student!');
    assert.equal(result.provider, 'groq');
    assert.equal(result.finishReason, 'stop');
    assert.deepEqual(result.toolCalls, []);
});

test('tracks token usage correctly', async () => {
    const provider = createGroqProvider(config, {
        fetchImpl: async () => mockResponse(
            200,
            successfulResponse({
                content: 'Hello!',
            })
        ),
    });

    const result = await provider.complete({
        messages,
    });

    assert.deepEqual(result.usage, {
        inputTokens: 100,
        outputTokens: 20,
        totalTokens: 120,
    });
});

test('normalizes native function calls', async () => {
    const provider = createGroqProvider(config, {
        fetchImpl: async () => mockResponse(
            200,
            successfulResponse({
                content: null,
                tool_calls: [
                    {
                        id: 'call_1',
                        type: 'function',
                        function: {
                            name: 'get_my_schedule',
                            arguments: '{"day":"Monday"}',
                        },
                    },
                ],
            })
        ),
    });

    const result = await provider.complete({
        messages,
    });

    assert.equal(result.content, '');

    assert.deepEqual(result.toolCalls, [
        {
            id: 'call_1',
            name: 'get_my_schedule',
            arguments: '{"day":"Monday"}',
        },
    ]);
});

test('sends tool definitions to provider', async () => {
    const tools = [
        {
            type: 'function',
            function: {
                name: 'get_my_schedule',
                description: 'Retrieve schedule.',
                parameters: {
                    type: 'object',
                    properties: {},
                },
            },
        },
    ];

    const provider = createGroqProvider(config, {
        fetchImpl: async (url, options) => {
            const body = JSON.parse(options.body);

            assert.deepEqual(body.tools, tools);
            assert.equal(body.tool_choice, 'auto');
            assert.equal(
                body.parallel_tool_calls,
                false
            );

            return mockResponse(
                200,
                successfulResponse({
                    content: 'Done',
                })
            );
        },
    });

    await provider.complete({
        messages,
        tools,
    });
});

// ========================================
// ERROR HANDLING TESTS
// ========================================

test('handles API rate limits', async () => {
    const provider = createGroqProvider(config, {
        fetchImpl: async () => mockResponse(429),
    });

    await assert.rejects(
        provider.complete({ messages }),
        error => error.code === 'RATE_LIMITED'
            && error.status === 429
    );
});

test('handles invalid API credentials', async () => {
    const provider = createGroqProvider(config, {
        fetchImpl: async () => mockResponse(401),
    });

    await assert.rejects(
        provider.complete({ messages }),
        error => error.code === 'LLM_UNAVAILABLE'
    );
});

test('handles forbidden provider requests', async () => {
    const provider = createGroqProvider(config, {
        fetchImpl: async () => mockResponse(403),
    });

    await assert.rejects(
        provider.complete({ messages }),
        error => error.code === 'LLM_UNAVAILABLE'
    );
});

test('handles provider server errors', async () => {
    const provider = createGroqProvider(config, {
        fetchImpl: async () => mockResponse(500),
    });

    await assert.rejects(
        provider.complete({ messages }),
        error => error.code === 'LLM_UNAVAILABLE'
    );
});

test('handles malformed provider responses', async () => {
    const provider = createGroqProvider(config, {
        fetchImpl: async () => mockResponse(200, {}),
    });

    await assert.rejects(
        provider.complete({ messages }),
        LLMProviderError
    );
});

test('handles network errors without exposing secrets', async () => {
    const provider = createGroqProvider(config, {
        fetchImpl: async () => {
            throw new Error(
                'Internal error containing test-api-key'
            );
        },
    });

    await assert.rejects(
        provider.complete({ messages }),
        error => {
            assert.equal(
                error.code,
                'LLM_UNAVAILABLE'
            );

            assert.equal(
                error.message.includes('test-api-key'),
                false
            );

            return true;
        }
    );
});

test('handles request cancellation', async () => {
    const provider = createGroqProvider(config, {
        fetchImpl: async () => {
            const error = new Error('Aborted');
            error.name = 'AbortError';
            throw error;
        },
    });

    await assert.rejects(
        provider.complete({ messages }),
        error => error.message.includes('cancelled')
    );
});

test('handles provider timeout errors', async () => {
    const provider = createGroqProvider(config, {
        fetchImpl: async () => {
            const error = new Error('Timeout');
            error.name = 'TimeoutError';
            throw error;
        },
    });

    await assert.rejects(
        provider.complete({ messages }),
        error => error.message.includes('timed out')
    );
});


test('parses safe retry-after hints', () => {
    assert.equal(parseRetryAfter('12'), 12);
    assert.equal(parseRetryAfter('Mon, 07 Dec 2026 12:00:10 GMT', Date.parse('2026-12-07T12:00:00Z')), 10);
    assert.equal(parseRetryAfter('invalid'), undefined);
    assert.equal(parseRetryAfter('-2'), undefined);
});

test('rate limiting carries retry-after without automatically retrying', async () => {
    let calls = 0;
    const provider = createGroqProvider(config, { fetchImpl: async () => { calls++; return { ...mockResponse(429), headers: new Headers({ 'Retry-After': '12' }) }; } });
    await assert.rejects(provider.complete({ messages }), error => error.code === 'RATE_LIMITED' && error.retryAfterSeconds === 12);
    assert.equal(calls, 1);
});


test('shared provider cooldown skips extra API calls until retry-after elapses', async () => {
    let time = 1000;
    let calls = 0;
    const rateLimitState = { until: 0 };
    const deps = { now: () => time, rateLimitState, fetchImpl: async () => {
        calls++;
        return calls === 1 ? { ...mockResponse(429), headers: new Headers({ 'Retry-After': '10' }) }
            : mockResponse(200, successfulResponse({ content: 'OK' }));
    } };
    await assert.rejects(createGroqProvider(config, deps).complete({ messages }), e => e.retryAfterSeconds === 10);
    time += 4000;
    await assert.rejects(createGroqProvider(config, deps).complete({ messages }), e => e.retryAfterSeconds === 6);
    assert.equal(calls, 1);
    time += 6000;
    assert.equal((await createGroqProvider(config, deps).complete({ messages })).content, 'OK');
    assert.equal(calls, 2);
});

 test('forwards required tool choice on recovery', async () => {
    const tools = [{ type: 'function', function: { name: 'get_my_schedule', description: 'Get schedule', parameters: { type: 'object', properties: {} } } }];
    const provider = createGroqProvider(config, { fetchImpl: async (url, options) => {
        const body = JSON.parse(options.body);
        assert.equal(body.tool_choice, 'required');
        assert.deepEqual(body.tools, tools);
        return mockResponse(200, successfulResponse({ content: '', tool_calls: [{ id: 'call_1', type: 'function', function: { name: 'get_my_schedule', arguments: '{}' } }] }));
    } });
    const result = await provider.complete({ messages, tools, toolChoice: 'required' });
    assert.equal(result.toolCalls[0].name, 'get_my_schedule');
});
