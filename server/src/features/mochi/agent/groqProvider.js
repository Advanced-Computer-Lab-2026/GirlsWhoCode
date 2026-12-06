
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

export function createGroqProvider(
    config,
    { fetchImpl = globalThis.fetch } = {}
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
        signal,
    }) {
        const body = {
            model: config.model,
            messages,
            stream: false,
            temperature: 0.2,
            max_completion_tokens: 2048,
        };

        if (config.model.startsWith('openai/gpt-oss-')) {
            body.reasoning_effort = 'low';
            body.include_reasoning = false;
        }

        if (tools.length > 0) {
            body.tools = tools;
            body.tool_choice = 'auto';
            body.parallel_tool_calls = false;
        }

        const timeoutSignal = AbortSignal.timeout(
            config.limits.REQUEST_TIMEOUT_MS
        );

        const requestSignal = signal
            ? AbortSignal.any([signal, timeoutSignal])
            : timeoutSignal;

        try {
            const response = await fetchImpl(
                GROQ_API_URL,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${config.apiKey}`,
                    },
                    body: JSON.stringify(body),
                    signal: requestSignal,
                }
            );

            if (response.status === 429) {
                throw new LLMProviderError(
                    'Mochi has reached its API usage limit. Please try again later.',
                    'RATE_LIMITED',
                    429
                );
            }

            if (
                response.status === 401
                || response.status === 403
            ) {
                throw new LLMProviderError(
                    'LLM provider authentication failed.'
                );
            }

            if (!response.ok) {
                throw new LLMProviderError(
                    `Groq request failed (HTTP ${response.status}).`
                );
            }

            const result = await response.json();
            const choice = result.choices?.[0];

            if (!choice?.message) {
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
