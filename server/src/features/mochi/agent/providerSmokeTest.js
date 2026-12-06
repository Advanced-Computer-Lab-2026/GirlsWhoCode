
import { createLLMProvider } from './providerFactory.js';

async function run() {
    const provider = createLLMProvider();

    const result = await provider.complete({
        messages: [
            {
                role: 'system',
                content:
                    'You are Mochi, a friendly university academic assistant. Answer concisely.',
            },
            {
                role: 'user',
                content:
                    'Introduce yourself in one short sentence.',
            },
        ],
    });

    console.log('LLM connection successful!');
    console.log('Provider:', result.provider);
    console.log('Model:', result.model);
    console.log('Response:', result.content);
    console.log('Finish reason:', result.finishReason);
    console.log('Token usage:', result.usage);
}

run().catch(error => {
    console.error('LLM connection failed.');
    console.error('Code:', error.code);
    console.error('Message:', error.message);

    process.exitCode = 1;
});
