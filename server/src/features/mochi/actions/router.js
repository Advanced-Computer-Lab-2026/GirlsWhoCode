import { Router } from 'express';
import { z } from 'zod';
import { requireFeatureUser } from '../../../middleware/requireFeatureUser.js';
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
export function createActionHttpHandlers({ history, store = createActionStore(), service, recordAttempt } = {}) {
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
        recordAttempt,
    });
}

export function createMochiActionRouter(handlers) {
    // The attempted target is never resolved outside the ownership filter.
    // Record failures separately, not on the potentially unrelated action.
    async function rejected(req, operation, code) {
        if (!handlers.recordAttempt) return;
        const parsed = objectIdSchema.safeParse(req.params.id);
        const entry = { actorId: req.user.id, actor: req.user.actor,
            attemptedActionId: parsed.success ? parsed.data.toLowerCase() : null,
            operation, code, at: new Date() };
        try { await handlers.recordAttempt(entry); }
        catch { console.warn('[mochi action audit unavailable]', JSON.stringify(entry)); }
    }
    const router = Router();
    for (const operation of ['confirm', 'cancel']) {
        router.post(`/:id/${operation}`,
            requireFeatureUser,
            requireCsrfToken,
            async (req, res, next) => {
                if (['advising_student', 'administrator'].includes(req.user.actor)) return next();
                await rejected(req, operation, 'ROLE_DENIED');
                return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'You cannot access this resource.' } });
            },
            async (req, res, next) => {
                if (handlers.recordAttempt && !requestSchema.safeParse({ params: req.params ?? {},
                    query: req.query ?? {}, body: req.body ?? {} }).success) {
                    await rejected(req, operation, 'VALIDATION_ERROR');
                }
                return validateRequest(requestSchema)(req, res, next);
            },
            async (req, res) => {
                const actionId = req.validated.params.id.toLowerCase();
                try {
                    const action = pendingActionSchema.safeParse(await handlers[operation]({ user: req.user, actionId }));
                    if (!action.success || action.data.id !== actionId) {
                        throw fail(500, 'INTERNAL_ERROR', 'Invalid action service response.');
                    }
                    if (action.data.status === 'FAILED') await rejected(req, operation, 'DOMAIN_FAILED');
                    if (action.data.status === 'EXPIRED') await rejected(req, operation, 'ACTION_EXPIRED');
                    res.json({ data: { action: action.data } });
                } catch (error) {
                    const code = error?.status === 404 ? 'NOT_FOUND_OR_NOT_OWNED'
                        : error?.status === 403 ? 'ROLE_DENIED'
                        : error?.code === 'ACTION_EXPIRED' ? 'ACTION_EXPIRED'
                        : error?.code === 'ACTION_CONFLICT' ? 'ACTION_CONFLICT' : 'EXECUTION_ERROR';
                    await rejected(req, operation, code);
                    throw error;
                }
            },
        );
    }
    return router;
}
