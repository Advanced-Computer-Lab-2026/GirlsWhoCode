import { createGeminiProvider } from './geminiProvider.js';

import {
    getMochiConfig,
    assertMochiConfigured,
} from '../config.js';

import {
    createGroqProvider,
    LLMProviderError,
} from './groqProvider.js';

export function createLLMProvider(
    config = getMochiConfig(),
    dependencies = {}
) {
    assertMochiConfigured(config);

    switch (config.provider) {
        case 'groq':
            return createGroqProvider(
                config,
                dependencies
            );

        case 'gemini':
            return createGeminiProvider(config, dependencies);

        default:
            throw new LLMProviderError(
                'Unsupported LLM provider.'
            );
    }
}
