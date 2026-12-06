import { Router } from 'express';
import { z } from 'zod';
import { requireFeatureUser } from '../../middleware/requireFeatureUser.js';
import { requireCsrfToken } from '../../middleware/csrfProtection.js';
import { validateRequest } from '../../middleware/validateRequest.js';
import { chatResponseSchema, conversationParamsSchema, sendMessageSchema } from './contracts.js';
import { emptyInputSchema, toolContextSchema } from './toolContracts.js';
import { createMochiHistoryRouter } from './history/router.js';
import { createMochiHistoryService } from './history/service.js';
import { createPublicChatService } from './chat/chatService.js';

// The HTTP envelope extends the shared agent input. The client must keep this
// ID unchanged when retrying the same submission. The persistence layer will
// enforce request-level idempotency before executing any production agent call.
export const chatMessageRequestSchema = z.strictObject({
    params: conversationParamsSchema,
    query: emptyInputSchema,
    body: sendMessageSchema.extend({
        requestId: z.string().regex(/^[A-Za-z0-9_-]{1,128}$/),
    }),
});

function unavailable() {
    throw Object.assign(new Error('Mochi chat is not available yet.'), {
        status: 503, code: 'LLM_UNAVAILABLE',
    });
}

export function createMochiRouter({
    history = createMochiHistoryService(),
    // Fail closed until the persistent, idempotent chat service is connected.
    // Never call Groq directly from the route or substitute preview fixtures.
    sendMessage = unavailable,
} = {}) {
    const router = Router();
    router.post('/conversations/:id/messages',
        requireFeatureUser,
        requireCsrfToken,
        validateRequest(chatMessageRequestSchema),
        async (req, res) => {
            const conversationId = req.validated.params.id.toLowerCase();
            const context = toolContextSchema.parse({
                id: req.user.id,
                actor: req.user.actor,
                studentId: req.user.studentId,
                studentType: req.user.studentType,
                studentNumber: req.user.studentNumber,
                conversationId,
            });
            // Verify ownership before invoking the chat service. The service
            // must independently check ownership when persisting messages.
            // Do not forward any historical content at this stage.
            await history.getAuthorizedAgentContext(context.id, conversationId);
            const { message, pageContext, requestId } = req.validated.body;
            const result = await sendMessage({ context, message, pageContext, requestId });
            const response = chatResponseSchema.safeParse({
                data: { conversationId, message: result },
            });
            if (!response.success || response.data.data.message.role !== 'assistant') {
                throw Object.assign(new Error('Invalid chat service response.'), {
                    status: 500, code: 'INTERNAL_ERROR',
                });
            }
            res.json(response.data);
        },
    );
    router.use('/conversations', createMochiHistoryRouter(history));
    return router;
}

// Deliberately no permission revalidator or academic tool registration until
// the academic provenance contract is ready. The injectable router factory
// still fails closed if a chat service is not supplied.
const history = createMochiHistoryService();
export const mochiRouter = createMochiRouter({ history, sendMessage: createPublicChatService({ history }) });
