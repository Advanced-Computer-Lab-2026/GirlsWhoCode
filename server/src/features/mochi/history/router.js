import { Router } from 'express';
import { requireCsrfToken } from '../../../middleware/csrfProtection.js';
import { requireFeatureUser } from '../../../middleware/requireFeatureUser.js';
import { validateRequest } from '../../../middleware/validateRequest.js';
import { conversationCollectionRequestSchema, conversationDetailRequestSchema, historyListRequestSchema } from './schemas.js';
import { createMochiHistoryService } from './service.js';

export function createMochiHistoryRouter(service = createMochiHistoryService()) {
    const router = Router();

    router.post(
        '/',
        requireFeatureUser,
        requireCsrfToken,
        validateRequest(conversationCollectionRequestSchema),
        async (req, res) => {
            const conversation = await service.createConversation(req.user.id);
            res.status(201).json({ data: { conversation } });
        },
    );

    router.get('/', requireFeatureUser, validateRequest(historyListRequestSchema), async (req, res) => {
        const { conversations, nextCursor } = await service.listConversations(req.user.id, req.validated.query);
        if (nextCursor) res.links({ next: `?cursor=${nextCursor}` });
        res.json({ data: { conversations } });
    });

    router.get('/:id', requireFeatureUser, validateRequest(conversationDetailRequestSchema), async (req, res) => {
        const conversation = await service.getConversation(req.user.id, req.validated.params.id);
        res.json({ data: { conversation } });
    });

    return router;
}

export const mochiHistoryRouter = createMochiHistoryRouter();
