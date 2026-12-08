
import { z } from 'zod';
import { MOCHI_LIMITS } from './contracts.js';

const environmentSchema = z.object({
    MOCHI_ENABLED: z
        .enum(['true', 'false'])
        .default('false'),

    MOCHI_PROVIDER: z
        .enum(['groq', 'gemini'])
        .default('groq'),

    MOCHI_MODEL: z.string().trim().min(1).optional(),

    GROQ_API_KEY: z.string().trim().optional(),

    GEMINI_API_KEY: z.string().trim().optional(),
});

export const DEFAULT_GROQ_MODEL = 'openai/gpt-oss-120b';

export function getMochiConfig(env = process.env) {
    const values = environmentSchema.parse(env);

    const provider = values.MOCHI_PROVIDER;
    const enabled = values.MOCHI_ENABLED === 'true';

    const model = values.MOCHI_MODEL
        ?? (provider === 'groq' ? DEFAULT_GROQ_MODEL : null);

    const apiKey = provider === 'groq'
        ? values.GROQ_API_KEY
        : values.GEMINI_API_KEY;

    return Object.freeze({
        enabled,
        provider,
        model,
        apiKey: apiKey || null,
        limits: MOCHI_LIMITS,
        rateLimitRecoveryMs: 20000,
    });
}

export function assertMochiConfigured(config) {
    if (!config.enabled) {
        throw new Error('Mochi Copilot is disabled.');
    }

    if (!config.apiKey) {
        throw new Error(
            `API key is missing for provider: ${config.provider}.`
        );
    }

    if (!config.model) {
        throw new Error(
            `Model is missing for provider: ${config.provider}.`
        );
    }

    return config;
}
