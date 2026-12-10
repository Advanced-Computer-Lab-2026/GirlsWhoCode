import { randomUUID } from 'node:crypto';
import { LLMProviderError, parseRetryAfter } from './groqProvider.js';

// Retain the native model parts, including opaque thought signatures, only in
// the current agent turn. Never persist them or expose them in the chat UI.
function toNativeMessages(messages) {
    const system = [];
    const contents = [];
    const calls = new Map();
    for (const message of messages) {
        if (message.role === 'system') {
            system.push({ text: message.content });
        } else if (message.role === 'assistant' && message.tool_calls?.length) {
            const native = message.geminiContent;
            if (!native || native.role !== 'model' || !Array.isArray(native.parts)) {
                throw new LLMProviderError('Missing Gemini tool continuation.');
            }
            const parts = native.parts.filter(part => part.functionCall);
            if (parts.length !== message.tool_calls.length) throw new LLMProviderError('Invalid Gemini continuation.');
            for (let i = 0; i < parts.length; i++) {
                const call = message.tool_calls[i];
                const fc = parts[i].functionCall;
                if (fc.name !== call.function.name || (fc.id && fc.id !== call.id)) throw new LLMProviderError('Invalid Gemini tool identity.');
                calls.set(call.id, fc);
            }
            contents.push(native);
        } else if (message.role === 'tool') {
            const call = calls.get(message.tool_call_id);
            if (!call) throw new LLMProviderError('Unknown Gemini tool response.');
            const response = JSON.parse(message.content);
            contents.push({ role: 'user', parts: [{ functionResponse: {
                name: call.name, ...(call.id ? { id: call.id } : {}), response,
            } }] });
            calls.delete(message.tool_call_id);
        } else if (message.role === 'assistant' || message.role === 'user') {
            contents.push({ role: message.role === 'assistant' ? 'model' : 'user', parts: [{ text: message.content }] });
        } else {
            throw new LLMProviderError('Unsupported Gemini message role.');
        }
    }
    return { contents, ...(system.length ? { systemInstruction: { parts: system } } : {}) };
}

export function createGeminiProvider(config, { fetchImpl = globalThis.fetch, rateLimitState = { until: 0 }, now = Date.now } = {}) {
    if (!config.apiKey || !config.model || !/^[a-zA-Z0-9._-]+$/.test(config.model)) {
        throw new LLMProviderError('Gemini configuration is invalid.');
    }
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${config.model}:generateContent`;
    function rateError(seconds) {
        const error = new LLMProviderError('Mochi has reached its API usage limit. Please try again later.', 'RATE_LIMITED', 429);
        error.retryAfterSeconds = seconds;
        return error;
    }
    async function complete({ messages, tools = [], toolChoice = 'auto', signal } = {}) {
        const remaining = Math.ceil((rateLimitState.until - now()) / 1000);
        if (remaining > 0) throw rateError(remaining);
        const timeout = AbortSignal.timeout(config.limits.REQUEST_TIMEOUT_MS);
        const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
        try {
            const body = { ...toNativeMessages(messages), generationConfig: { maxOutputTokens: 2048 } };
            if (tools.length) {
                body.systemInstruction ??= { parts: [] };
                body.systemInstruction.parts.push({ text: 'Call at most one function per response. Observe its result before choosing another function.' });
                body.tools = [{ functionDeclarations: tools.map(({ function: fn }) => ({
                    name: fn.name, description: fn.description, parametersJsonSchema: fn.parameters,
                })) }];
                body.toolConfig = { functionCallingConfig: { mode: toolChoice === 'required' ? 'ANY' : 'AUTO' } };
            }
            const accumulatedUsage = { inputTokens: 0, outputTokens: 0, totalTokens: 0 };
            for (let attempt = 1; attempt <= 2; attempt++) {
                let response;
                try {
                    response = await fetchImpl(url, {
                        method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': config.apiKey },
                        body: JSON.stringify(body), signal: requestSignal,
                    });
                } catch (error) {
                    if (attempt === 1 && !requestSignal.aborted) continue;
                    throw error;
                }
                let data;
                try { data = await response.json(); } catch { data = {}; }
                if (process.env.MOCHI_TIMING_LOGS === 'true') console.info('[mochi provider]', JSON.stringify({ provider: 'gemini', status: response.status, attempt }));
                if (attempt === 1 && [500, 502, 503, 504].includes(response.status) && !requestSignal.aborted) continue;
                if (!response.ok) {
                    if (response.status === 429) {
                        const retryInfo = data.error?.details?.find(item => item['@type'] === 'type.googleapis.com/google.rpc.RetryInfo');
                        const raw = retryInfo?.retryDelay;
                        const seconds = parseRetryAfter(response.headers?.get?.('retry-after'), now()) ??
                            (typeof raw === 'string' && /^\d+(?:\.\d+)?s$/.test(raw) ? Math.ceil(parseFloat(raw)) : undefined);
                        if (seconds > 0) rateLimitState.until = Math.max(rateLimitState.until, now() + seconds * 1000);
                        throw rateError(seconds);
                    }
                    const error = new LLMProviderError(`Gemini request failed (HTTP ${response.status}).`);
                    if (response.status === 413) error.payloadTooLarge = true;
                    throw error;
                }
                const candidate = data.candidates?.[0];
                const native = candidate?.content;
                if (native?.role !== 'model' || !Array.isArray(native.parts)) throw new LLMProviderError('Gemini returned an invalid or blocked response.');
                const toolCalls = native.parts.filter(part => part.functionCall).map(({ functionCall: call }) => ({
                    id: call.id ?? randomUUID(), name: call.name, arguments: JSON.stringify(call.args ?? {}),
                }));
                // Existing agent accepts one call at a time. Reject parallel calls rather
                // than silently dropping any or bypassing argument validation.
                const finishReason = candidate.finishReason === 'STOP' ? (toolCalls.length ? 'tool_calls' : 'stop') : 'incomplete';
                const usage = data.usageMetadata ?? {};
                accumulatedUsage.inputTokens += usage.promptTokenCount ?? 0;
                accumulatedUsage.outputTokens += (usage.candidatesTokenCount ?? 0) + (usage.thoughtsTokenCount ?? 0);
                accumulatedUsage.totalTokens += usage.totalTokenCount ?? 0;
                if (toolCalls.length > 1) {
                    if (attempt === 1 && !requestSignal.aborted) {
                        body.systemInstruction ??= { parts: [] };
                        body.systemInstruction.parts.push({ text: 'Select exactly one function call now. Do not issue parallel calls.' });
                        continue;
                    }
                    return { provider: 'gemini', model: config.model, content: '', toolCalls: [], finishReason: 'incomplete', usage: accumulatedUsage };
                }
                return { provider: 'gemini', model: data.modelVersion ?? config.model,
                    content: native.parts.filter(part => !part.thought && typeof part.text === 'string').map(part => part.text).join(''),
                    toolCalls, finishReason, ...(toolCalls.length ? { geminiContent: native } : {}),
                    usage: accumulatedUsage };
            }
            throw new LLMProviderError('Gemini request could not be completed.');
        } catch (error) {
            if (error instanceof LLMProviderError) throw error;
            throw new LLMProviderError('Unable to communicate with Gemini or the request was cancelled.');
        }
    }
    return Object.freeze({ name: 'gemini', complete });
}
