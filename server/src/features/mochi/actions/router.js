import { Router } from 'express';
import { z } from 'zod';
import { requireFeatureUser, requireFeatureActors } from '../../../middleware/requireFeatureUser.js';
import { requireCsrfToken } from '../../../middleware/csrfProtection.js';
import { validateRequest } from '../../../middleware/validateRequest.js';
import { actionParamsSchema, confirmationBodySchema, objectIdSchema, pendingActionSchema } from '../contracts.js';
import { emptyInputSchema, toolContextSchema } from '../toolContracts.js';
import { createActionStore } from './actionStore.js';
import { createProposalService } from './proposalService.js';

const requestSchema = z.strictObject({
    params: actionParamsSchema,
    query: emptyInputSchema,
    body: confirmationBodySchema,
});

const fail = (status, code, message) => Object.assign(new Error(message), { status, code });

// Resolve the conversation from a scoped, server-owned record. Clients cannot
// supply a conversation ID, actor, student ID, or replacement action arguments.
export function createActionHttpHandlers({ history, store = createActionStore(), service } = {}) {
    const proposals = service ?? createProposalService({
        store,
        verifyConversation: async context => {
            await history.getAuthorizedAgentContext(context.id, context.conversationId);
            return true;
        },
        // Fail closed until the domain adapters are installed.
        validatePreview: async () => { throw fail(503, 'LLM_UNAVAILABLE', 'Academic action validation is unavailable.'); },
    });

    async function dispatch(operation, { user, actionId }) {
        const id = objectIdSchema.parse(actionId).toLowerCase();
        const owned = await store.findOwned({
            _id: id, ownerId: user.id, actor: user.actor, studentId: user.studentId ?? null,
        });
        if (!owned) throw fail(404, 'NOT_FOUND', 'Action not found.');
        const context = toolContextSchema.parse({
            id: user.id, actor: user.actor, studentId: user.studentId,
            studentType: user.studentType, studentNumber: user.studentNumber,
            conversationId: String(owned.conversationId),
        });
        return proposals[operation]({ context, actionId: id });
    }
    return Object.freeze({
        confirm: input => dispatch('confirm', input),
        cancel: input => dispatch('cancel', input),
    });
}

export function createMochiActionRouter(handlers) {
    const router = Router();
    for (const operation of ['confirm', 'cancel']) {
        router.post(`/:id/${operation}`,
            requireFeatureUser,
            requireFeatureActors('advising_student', 'administrator'),
            requireCsrfToken,
            validateRequest(requestSchema),
            async (req, res) => {
                const actionId = req.validated.params.id.toLowerCase();
                const action = pendingActionSchema.safeParse(await handlers[operation]({ user: req.user, actionId }));
                if (!action.success || action.data.id !== actionId) {
                    throw fail(500, 'INTERNAL_ERROR', 'Invalid action service response.');
                }
                res.json({ data: { action: action.data } });
            },
        );
    }
    return router;
}
