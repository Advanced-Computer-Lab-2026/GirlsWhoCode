import { messageSchema, sendMessageSchema } from '../contracts.js';
import { STUDENT_ACTORS, toolContextSchema } from '../toolContracts.js';
import { requestIdentity, createChatRequestStore } from './requestStore.js';
import { createAgentService } from '../agent/agentService.js';
import { createToolRegistry } from '../agent/toolRegistry.js';
import { createLLMProvider } from '../agent/providerFactory.js';
import { actionProvenance } from '../actions/runtime.js';

const PUBLIC = Object.freeze({ kind: 'public' });
const error = (status, code, message) => Object.assign(new Error(message), { status, code });

// Public context plus optional protected proposal responses. The production
// history service must exclude protected entries from agent context. 'public'
// describes provenance, NOT public access to a private conversation.
export function createPublicChatService({
    history,
    allowProposals = false,
    requestStore = createChatRequestStore(),
    createAgent = () => createAgentService({ provider: createLLMProvider(), registry: createToolRegistry([]), publicChatOnly: true }),
} = {}) {
    if (!history) throw new TypeError('A fail-closed history service is required.');
    return async function sendMessage({ context, message, pageContext, requestId } = {}) {
        const identity = toolContextSchema.safeParse(context);
        if (!identity.success || (STUDENT_ACTORS.includes(identity.data.actor) && !identity.data.studentId)) {
            throw error(403, 'FORBIDDEN', 'Valid authenticated context is required.');
        }
        const input = sendMessageSchema.safeParse({ message, pageContext });
        if (!input.success || typeof requestId !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(requestId)) {
            throw error(400, 'VALIDATION_ERROR', 'Invalid chat request.');
        }
        const ownerId = identity.data.id.toLowerCase();
        const conversationId = identity.data.conversationId.toLowerCase();
        // Ownership is checked again here, not just by the HTTP route.
        const publicHistory = await history.getAuthorizedAgentContext(ownerId, conversationId);
        const key = requestIdentity({ context: identity.data, requestId, ...input.data });
        const { acquired, record } = await requestStore.claim(key);
        if (record.fingerprint !== key.fingerprint || String(record.ownerId) !== ownerId
            || String(record.conversationId) !== conversationId || record.requestId !== requestId) {
            throw error(409, 'REQUEST_CONFLICT', 'This request ID was already used with different input.');
        }
        if (!acquired) {
            if (record.status === 'SUCCEEDED') {
                // Never return a cached raw response from the request ledger.
                // Replay through the owner- and permission-aware history service.
                const conversation = await history.getConversation(ownerId, conversationId);
                const saved = conversation.messages.find(item => item.id === record.assistantMessageId && item.role === 'assistant');
                if (!saved) throw error(403, 'FORBIDDEN', 'This previous response is no longer available.');
                return messageSchema.parse(saved);
            }
            if (record.status === 'RUNNING') throw error(409, 'REQUEST_IN_PROGRESS', 'This request is already running or its outcome is uncertain. Check conversation history before starting another request.');
            throw error(409, 'REQUEST_FAILED', 'This request failed. Start a new submission if you wish to try again.');
        }
        try {
            let agent;
            try { agent = createAgent(); }
            catch { throw error(503, 'LLM_UNAVAILABLE', 'Mochi is disabled or the LLM provider is unavailable.'); }
            const userMessage = messageSchema.parse({
                id: record.userMessageId, role: 'user', content: input.data.message,
                createdAt: new Date().toISOString(),
            });
            const userSaved = await history.appendMessage(ownerId, conversationId, userMessage, { requestId, provenance: PUBLIC });
            if (!userSaved || userSaved.id !== userMessage.id) throw error(500, 'INTERNAL_ERROR', 'Could not verify saved user message.');
            const result = await agent.run({ ...input.data, context: identity.data, publicHistory });
            // Only the explicitly integrated proposal registry may return protected results.
            // Never persist arbitrary read-tool content, cards or model claims as public.
            if (!result || !Array.isArray(result.cards) || result.cards.length !== 0) {
                throw error(503, 'LLM_UNAVAILABLE', 'Academic tool integration is not available yet.');
            }
            let provenance = PUBLIC;
            let content = result.content;
            let pendingAction = null;
            if (result.pendingAction && allowProposals && result.toolCalls > 0
                && result.requiresPermissionRevalidation === true && result.stopReason === 'confirmation_required') {
                pendingAction = result.pendingAction;
                provenance = actionProvenance(pendingAction.id);
                content = `${pendingAction.summary}\n\nPlease explicitly confirm or cancel this proposed action.`;
            } else if (allowProposals && result.pendingAction === null && result.toolCalls > 0) {
                // Only a generic response is safe after a failed proposal tool.
                content = 'I could not prepare an academic action. Check the required information and try again.';
            } else if (result.requiresPermissionRevalidation !== false || result.toolCalls !== 0 || result.pendingAction !== null) {
                throw error(503, 'LLM_UNAVAILABLE', 'Academic tool integration is not available yet.');
            }
            const assistant = messageSchema.parse({
                id: record.assistantMessageId, role: 'assistant', content,
                createdAt: new Date().toISOString(), cards: [], pendingAction,
            });
            const saved = await history.appendMessage(ownerId, conversationId, assistant, { requestId, provenance });
            if (!saved || saved.id !== assistant.id || (pendingAction && saved.pendingAction?.id !== pendingAction.id)) throw error(500, 'INTERNAL_ERROR', 'Could not verify saved assistant message.');
            await requestStore.finish(key._id, 'SUCCEEDED');
            return messageSchema.parse(saved);
        } catch (cause) {
            // Never release a claim to permit re-execution after an ambiguous error.
            // If this update fails, the durable RUNNING claim still blocks retries.
            try { await requestStore.finish(key._id, 'FAILED'); } catch { /* fail closed */ }
            if (Number.isInteger(cause?.status) && typeof cause?.code === 'string') throw cause;
            throw error(500, 'INTERNAL_ERROR', 'Mochi could not complete the request.');
        }
    };
}
