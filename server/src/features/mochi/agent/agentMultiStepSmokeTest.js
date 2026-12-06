import assert from 'node:assert/strict';
import { z } from 'zod';
import { createAgentService } from './agentService.js';
import { createToolRegistry } from './toolRegistry.js';
import { createLLMProvider } from './providerFactory.js';
import { toolSuccess, toolFailure } from '../toolContracts.js';

// Synthetic records only. No database or academic writes.
const ID = '507f1f77bcf86cd799439011';
const SLOT = '507f1f77bcf86cd799439012';
const context = { id: ID, actor: 'advising_student', studentId: ID, conversationId: ID };
const trace = [];
const base = { allowedActors: ['advising_student'], kind: 'read' };
const registry = createToolRegistry([
    { ...base, name: 'get_my_schedule', description: 'Get the current student schedule, including the current slot ID for each class.',
        inputSchema: z.strictObject({}), execute: async () => {
            trace.push({ tool: 'get_my_schedule' });
            return toolSuccess({ classes: [{ courseCode: 'CSEN501', type: 'Tutorial', day: 'Monday', slot: 2, currentSlotId: SLOT }] });
        } },
    { ...base, name: 'get_slot_alternatives', description: 'Find verified conflict-free alternatives for a current slot. Requires the exact currentSlotId returned by get_my_schedule.',
        inputSchema: z.strictObject({ currentSlotId: z.string().regex(/^[a-f0-9]{24}$/) }), execute: async ({ currentSlotId }) => {
            trace.push({ tool: 'get_slot_alternatives', currentSlotId });
            if (currentSlotId !== SLOT) return toolFailure('NOT_FOUND', 'Unknown slot.');
            return toolSuccess({ alternatives: [{ courseCode: 'CSEN501', type: 'Tutorial', day: 'Wednesday', slot: 3, conflictFree: true }] });
        } },
    { ...base, name: 'get_my_wallet', description: 'Get the current student wallet balance.', inputSchema: z.strictObject({}), execute: async () => {
        trace.push({ tool: 'get_my_wallet' });
        return toolSuccess({ balance: 100 });
    } },
]);

async function main() {
    const agent = createAgentService({ provider: createLLMProvider(), registry });
    const result = await agent.run({ context, message: 'Find my current CSEN501 tutorial and check its verified conflict-free alternative. Tell me the alternative day and slot. Do not submit any request.' });
    console.log('Executed tools:', JSON.stringify(trace, null, 2));
    console.log('Response:', result.content);
    console.log('Stop reason:', result.stopReason);
    console.log('LLM iterations:', result.iterations);
    console.log('Usage:', result.usage);
    assert.equal(result.stopReason, 'completed');
    assert.deepEqual(trace, [{ tool: 'get_my_schedule' }, { tool: 'get_slot_alternatives', currentSlotId: SLOT }]);
    assert.equal(result.toolCalls, 2);
    assert.equal(result.iterations, 3);
    assert.equal(result.pendingAction, null);
    assert.match(result.content, /Wednesday/i);
    assert.match(result.content, /(?:slot[\s*:]*3\b|3\s*(?:rd)?[\s*]*slot)/i);
    console.log('Live multi-step agent test passed!');
}
main().catch(error => { console.error('Live multi-step test failed:', error.message); process.exitCode = 1; });
