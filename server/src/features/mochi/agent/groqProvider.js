import { setTimeout as delay } from 'node:timers/promises';

const GROQ_API_URL =
    'https://api.groq.com/openai/v1/chat/completions';

export class LLMProviderError extends Error {
    constructor(message, code = 'LLM_UNAVAILABLE', status = 503) {
        super(message);

        this.name = 'LLMProviderError';
        this.code = code;
        this.status = status;
    }
}

// Retry-After may be a delay in seconds or an HTTP date. Ignore invalid hints.
export function parseRetryAfter(value, now = Date.now()) {
    if (typeof value !== 'string' || !value.trim()) return undefined;
    const raw = value.trim();
    const seconds = /^\d+$/.test(raw) ? Number(raw) : /^\w{3}, /.test(raw) ? Math.ceil((Date.parse(raw) - now) / 1000) : NaN;
    return Number.isSafeInteger(seconds) && seconds >= 0 ? seconds : undefined;
}

export function createGroqProvider(
    config,
    { fetchImpl = globalThis.fetch, rateLimitState = { until: 0 }, now = Date.now, sleep = delay } = {}
) {
    if (!config.apiKey) {
        throw new LLMProviderError(
            'Groq API key is missing.'
        );
    }

    if (!config.model) {
        throw new LLMProviderError(
            'Groq model is missing.'
        );
    }

    async function complete({
        messages,
        tools = [],
        historyMessageCount = 0,
        toolChoice = 'auto',
        signal,
    }) {
        // Bound recovery to the original deadline and never repeat local tools.
        const retryBudget = config.rateLimitRecoveryMs ?? 0;
        let waited = 0;
        let retries = 0;
        const rateError = seconds => {
            const error = new LLMProviderError('Mochi has reached its API usage limit. Please try again later.', 'RATE_LIMITED', 429);
            error.retryAfterSeconds = seconds;
            return error;
        };
        const body = {
            model: config.model,
            messages,
            stream: false,
            temperature: 0.2,
            max_completion_tokens: 1536,
        };

        if (config.model.startsWith('openai/gpt-oss-')) {
            body.reasoning_effort = 'low';
            body.include_reasoning = false;
        }

        if (tools.length > 0) {
            body.tools = tools;
            body.tool_choice = toolChoice === 'required' ? 'required' : 'auto';
            body.parallel_tool_calls = false;
        }

        const timeoutSignal = AbortSignal.timeout(
            config.limits.REQUEST_TIMEOUT_MS
        );

        const requestSignal = signal
            ? AbortSignal.any([signal, timeoutSignal])
            : timeoutSignal;

        try {
            const send = payload => fetchImpl(GROQ_API_URL, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${config.apiKey}`,
                },
                body: JSON.stringify(payload),
                signal: requestSignal,
            });
            const waitForQuota = async seconds => {
                const ms = Math.max(1000, seconds * 1000 + 150);
                if (retries >= 2 || waited + ms > retryBudget || requestSignal.aborted) throw rateError(seconds);
                retries++;
                waited += ms;
                await sleep(ms, undefined, { signal: requestSignal });
            };
            const sendWithRecovery = async payload => {
                for (;;) {
                    const remaining = Math.ceil((rateLimitState.until - now()) / 1000);
                    if (remaining > 0) { await waitForQuota(remaining); continue; }
                    const response = await send(payload);
                    if (response.status !== 429) return response;
                    const hint = parseRetryAfter(response.headers?.get?.('retry-after'), now());
                    const seconds = hint ?? 1;
                    const until = now() + seconds * 1000;
                    if (seconds > 0 && Number.isSafeInteger(until)) rateLimitState.until = Math.max(rateLimitState.until, until);
                    if (!retryBudget) throw rateError(hint);
                    // Consume rejected response before retrying; never log its body.
                    await response.json().catch(() => {});
                    await waitForQuota(seconds);
                }
            };
            // One payload recovery per provider completion. Drop only older history,
            // never the current user message, system instructions or current tool results.
            let payloadRetried = false;
            const sendWithPayloadRecovery = async payload => {
                let response = await sendWithRecovery(payload);
                if (response.status === 413 && !payloadRetried && !requestSignal.aborted) {
                    payloadRetried = true;
                    await response.json().catch(() => {});
                    const count = Number.isSafeInteger(historyMessageCount) && historyMessageCount >= 0
                        && historyMessageCount < payload.messages.length - 1 && payload.messages[0]?.role === 'system'
                        ? historyMessageCount : 0;
                    const drop = Math.max(0, count - 2);
                    const retryMessages = [payload.messages[0], ...payload.messages.slice(1 + drop)];
                    if (process.env.MOCHI_TIMING_LOGS === 'true') console.info('[mochi provider]', JSON.stringify({ status: 413, recovery: 'compact_once', droppedHistoryMessages: drop }));
                    response = await sendWithRecovery({ ...payload, messages: retryMessages, max_completion_tokens: 768 });
                }
                return response;
            };
            let response = await sendWithPayloadRecovery(body);
            let category = 'other_http_error';
            const classify = async value => {
                try {
                    const code = (await value.json())?.error?.code;
                    return ['tool_use_failed', 'invalid_request_error', 'invalid_tool_call',
                        'context_length_exceeded', 'model_not_found', 'model_decommissioned'].includes(code)
                        ? code : 'other_http_error';
                } catch { return 'other_http_error'; }
            };
            if (!response.ok && response.status !== 429 && response.status !== 401 && response.status !== 403) {
                category = await classify(response);
            }
            // Retry generation only: a rejected provider response has not executed a local tool.
            // Preserve the exact allowlist and conversation; reuse the original deadline.
            if (response.status === 400 && category === 'tool_use_failed' && tools.length > 0 && !requestSignal.aborted) {
                const instruction = 'For tool calls, use exactly one supplied function name and valid JSON arguments matching its schema. Do not invent arguments or IDs. Ask for clarification if required values are missing.';
                const retryMessages = messages[0]?.role === 'system' && typeof messages[0].content === 'string'
                    ? [{ ...messages[0], content: `${messages[0].content}\n${instruction}` }, ...messages.slice(1)]
                    : [{ role: 'system', content: instruction }, ...messages];
                if (process.env.MOCHI_TIMING_LOGS === 'true') console.info('[mochi provider]', JSON.stringify({ status: 400, category, recovery: 'retry_once', toolCount: tools.length, messageCount: messages.length }));
                response = await sendWithPayloadRecovery({ ...body, messages: retryMessages, temperature: 0,
                    ...(config.model.startsWith('openai/gpt-oss-') ? { reasoning_effort: 'medium' } : {}) });
                category = !response.ok && ![429, 401, 403].includes(response.status)
                    ? await classify(response) : 'other_http_error';
                if (response.ok && process.env.MOCHI_TIMING_LOGS === 'true') console.info('[mochi provider]', JSON.stringify({ recovery: 'success' }));
            }

            if (
                response.status === 401
                || response.status === 403
            ) {
                if (process.env.MOCHI_TIMING_LOGS === 'true') console.info('[mochi provider]', JSON.stringify({ status: response.status, category: 'authentication' }));
                throw new LLMProviderError(
                    'LLM provider authentication failed.'
                );
            }

            if (response.status === 413 || category === 'context_length_exceeded') {
                const error = new LLMProviderError('The academic response is too large. Try a narrower question.');
                error.payloadTooLarge = true;
                throw error;
            }
            if (!response.ok) {
                // Never expose provider error bodies or failed generations.
                if (process.env.MOCHI_TIMING_LOGS === 'true') {
                    console.info('[mochi provider]', JSON.stringify({ status: response.status, category,
                        toolCount: tools.length, messageCount: messages.length }));
                }
                throw new LLMProviderError(
                    `Groq request failed (HTTP ${response.status}).`
                );
            }

            const result = await response.json();
            const choice = result.choices?.[0];

            if (!choice?.message) {
                if (process.env.MOCHI_TIMING_LOGS === 'true') console.info('[mochi provider]', JSON.stringify({ category: 'invalid_response' }));
                throw new LLMProviderError(
                    'The LLM returned an invalid response.'
                );
            }

            const message = choice.message;

            return {
                provider: 'groq',
                model: result.model ?? config.model,

                content: message.content ?? '',

                toolCalls: (message.tool_calls ?? []).map(
                    call => ({
                        id: call.id,
                        name: call.function.name,
                        arguments: call.function.arguments,
                    })
                ),

                finishReason: choice.finish_reason,

                usage: {
                    inputTokens:
                        result.usage?.prompt_tokens ?? 0,

                    outputTokens:
                        result.usage?.completion_tokens ?? 0,

                    totalTokens:
                        result.usage?.total_tokens ?? 0,
                },
            };
        } catch (error) {
            if (error instanceof LLMProviderError) {
                throw error;
            }
            if (process.env.MOCHI_TIMING_LOGS === 'true') console.info('[mochi provider]', JSON.stringify({ category: ['TimeoutError', 'AbortError'].includes(error?.name) ? 'timeout_or_cancelled' : 'network_or_parse_error' }));

            if (
                error.name === 'TimeoutError'
                || error.name === 'AbortError'
            ) {
                throw new LLMProviderError(
                    'The LLM request timed out or was cancelled.'
                );
            }

            throw new LLMProviderError(
                'Unable to communicate with the LLM provider.'
            );
        }
    }

    return Object.freeze({
        name: 'groq',
        complete,
    });
}
