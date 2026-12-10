import { createMochiRateLimiter } from './chat/rateLimiter.js';
import { MochiActionAttempt } from '../../models/MochiActionAttempt.js';
import { Router } from 'express';
import { getAcademicTermById, getAcademicTerms } from '../../services/academicTermService.js';
import { z } from 'zod';
import { requireFeatureUser } from '../../middleware/requireFeatureUser.js';
import { requireCsrfToken } from '../../middleware/csrfProtection.js';
import { validateRequest } from '../../middleware/validateRequest.js';
import { chatResponseSchema, conversationParamsSchema, sendMessageSchema } from './contracts.js';
import { emptyInputSchema, toolContextSchema } from './toolContracts.js';
import { createMochiHistoryRouter } from './history/router.js';
import { createMochiHistoryService } from './history/service.js';
import { createPublicChatService } from './chat/chatService.js';
import { createActionHttpHandlers, createMochiActionRouter } from './actions/router.js';
import { createActionRuntime, actionMessageContent, ACTION_RESOURCE } from './actions/runtime.js';
import { createAgentService } from './agent/agentService.js';
import { createToolRegistry } from './agent/toolRegistry.js';
import { createHistoryPermissionCheck } from './history/permission.js';
import { createTermLookup, TERM_RESOURCE } from './agent/termLookup.js';
import { readTools, revalidateReadPermission } from './tools/read/index.js';
import { createLLMProvider } from './agent/providerFactory.js';
import { createNavigationTool, isNavigationResource } from './tools/read/navigationTool.js';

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
    rateLimit = (_req, _res, next) => next(),
    actionHandlers = createActionHttpHandlers({ history }),
} = {}) {
    const router = Router();
    router.post('/conversations/:id/messages',
        requireFeatureUser,
        requireCsrfToken,
        validateRequest(chatMessageRequestSchema),
        rateLimit,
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
            await history.getAuthorizedAgentContext(context.id, conversationId, { skipMessages: true });
            const { message, pageContext, requestId } = req.validated.body;
            let result;
            try {
                result = await sendMessage({ context, message, pageContext, requestId });
            } catch (error) {
                if (error?.mochiRequestFailed === true && ['RATE_LIMITED', 'LLM_UNAVAILABLE'].includes(error.code)) {
                    const retryAfterSeconds = error.code === 'RATE_LIMITED' && Number.isSafeInteger(error.retryAfterSeconds)
                        && error.retryAfterSeconds >= 0 ? error.retryAfterSeconds : undefined;
                    if (retryAfterSeconds !== undefined) res.set('Retry-After', String(retryAfterSeconds));
                    return res.status(error.code === 'RATE_LIMITED' ? 429 : 503).json({ error: {
                        code: error.code,
                        message: error.code === 'RATE_LIMITED' ? 'Mochi has reached its API usage limit.' : 'Mochi could not complete the request.',
                        requestState: 'FAILED',
                        ...(retryAfterSeconds !== undefined ? { retryAfterSeconds } : {}),
                    } });
                }
                throw error;
            }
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
    router.use('/actions', createMochiActionRouter(actionHandlers));
    router.use('/conversations', createMochiHistoryRouter(history));
    return router;
}

// Read and proposal tools share the role-filtered registry. Protected history
// carries permission references into derived replies and validated cards.
const actions = createActionRuntime();
const termLookup = createTermLookup({ listTerms: getAcademicTerms, getTerm: getAcademicTermById });
const navigation = createNavigationTool();
const history = createMochiHistoryService({
    revalidatePermission: createHistoryPermissionCheck({ actionResource: ACTION_RESOURCE,
        revalidateAction: actions.revalidatePermission, revalidateRead: input => input?.reference?.resource === TERM_RESOURCE
            ? termLookup.revalidate(input) : isNavigationResource(input?.reference?.resource) ? navigation.revalidatePermission(input) : revalidateReadPermission(input) }),
    readCurrentAction: actions.readCurrentAction,
    includeProtectedAgentHistory: true,
    includeAgentProvenance: true,
    renderActionContent: actionMessageContent,
});
const registry = createToolRegistry([termLookup.tool, ...readTools, navigation.tool, ...actions.tools]);
const providerRateLimitState = { until: 0 };
export const mochiRouter = createMochiRouter({
    history, rateLimit: createMochiRateLimiter(),
    sendMessage: createPublicChatService({ history, allowProposals: true, allowReads: true, allowProtectedHistory: true,
        createAgent: () => createAgentService({ provider: createLLMProvider(undefined, { rateLimitState: providerRateLimitState }), registry, academicMode: true, enforceEvidence: true, collectReadProvenance: true, maxInputBytes: 96 * 1024,
            diagnostics: process.env.MOCHI_TIMING_LOGS === 'true' ? event => console.info('[mochi timing]', JSON.stringify(event)) : undefined }) }),
    actionHandlers: createActionHttpHandlers({ history, store: actions.store, service: actions.service,
        recordAttempt: entry => MochiActionAttempt.create(entry) }),
});
