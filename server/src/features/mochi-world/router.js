import { Router } from 'express';
import { requireFeatureActors, requireFeatureUser } from '../../middleware/requireFeatureUser.js';
import { createMochiWorldService, MochiWorldError } from './service.js';
import { createCompanionService } from './companion/service.js';
import { createSafetyService } from './companion/safety.js';
import {
    goalCreateSchema, goalUpdateSchema, historyQuerySchema, id, planAcceptSchema, planDismissSchema,
    preferencesSchema, sessionActionSchema, sessionStartSchema, companionUpdateSchema, companionFeedSchema, tableIdSchema,
    libraryCreateSchema, libraryRenameSchema, libraryGenerateSchema,
    communityBrowseSchema, communityContributeSchema, communityUpdateSchema, communityVoteSchema, communityBookmarkSchema,
    communityReportSchema, moderationQueueSchema, moderationActionSchema,
    roomPlaceSchema, roomMoveSchema, roomRemoveSchema, placementIdSchema, roomLayoutSaveSchema, wordGuessSchema,
} from './validation.js';
import { createLibraryService } from './library/service.js';
import { createCommunityModeration, createCommunityService } from './library/community.js';
import { createAcademicContext } from './academicContext.js';
import { createWordPuzzleService } from './words/service.js';

// Mounted at /api/mochi-world behind the global session + CSRF middleware in
// index.js. Student identity is always derived from the server-side session
// (req.user.studentId); no route accepts a studentId from the client.
export function createMochiWorldRouter({
    service = createMochiWorldService(),
    companion = createCompanionService(),
    safety = createSafetyService(),
    cafe = null,
    voice = null,
    room = null,
    library = createLibraryService({ academic: createAcademicContext() }),
    community = createCommunityService({ library }),
    moderation = createCommunityModeration(),
    words = createWordPuzzleService(),
} = {}) {
    const router = Router();
    const identityOf = req => ({ id: req.user.id, studentId: req.user.studentId, actor: req.user.actor });
    const param = (req, name) => id.parse(req.params[name]);
    const route = (handler, status = 200) => async (req, res, next) => {
        try {
            res.status(status).json({ data: await handler(req, identityOf(req)) });
        } catch (error) {
            if (error?.name === 'ZodError') {
                res.status(400).json({ error: { code: 'MOCHI_WORLD_INVALID', message: 'Check the fields and try again.',
                    errors: error.issues.map(issue => ({ field: issue.path.join('.'), message: issue.message })) } });
            } else if (error instanceof MochiWorldError) {
                res.status(error.status).json({ error: { code: error.code, message: error.message,
                    ...(error.details ? { details: error.details } : {}) } });
            } else {
                // Storage errors can contain query values and private study data.
                console.error('[mochi-world]', error);
                next(new Error("Mochi's World could not complete the operation."));
            }
        }
    };

    // ---- Community library moderation: coordinators only (registered before the student guard) ----
    const moderationRouter = Router();
    moderationRouter.get('/', route(req => moderation.queue(moderationQueueSchema.parse(req.query))));
    moderationRouter.get('/:resourceId', route(req => moderation.get(param(req, 'resourceId'))));
    moderationRouter.post('/:resourceId/actions', route((req, me) =>
        moderation.act(me, param(req, 'resourceId'), moderationActionSchema.parse(req.body))));
    router.use('/community-moderation', requireFeatureUser, requireFeatureActors('coordinator'), moderationRouter);

    router.use(requireFeatureUser, requireFeatureActors('normal_student', 'advising_student'));

    router.get('/courses', route((req, me) => service.courses(me)));

    router.get('/goals', route((req, me) => service.listGoals(me)));
    router.post('/goals', route((req, me) => service.createGoal(me, goalCreateSchema.parse(req.body)), 201));
    router.patch('/goals/:goalId', route((req, me) => service.updateGoal(me, param(req, 'goalId'), goalUpdateSchema.parse(req.body))));
    router.delete('/goals/:goalId', route((req, me) => service.deleteGoal(me, param(req, 'goalId'))));

    router.get('/sessions/active', route((req, me) => service.activeSession(me)));
    router.get('/sessions/history', route((req, me) => service.history(me, historyQuerySchema.parse(req.query))));
    router.post('/sessions', route((req, me) => service.startSession(me, sessionStartSchema.parse(req.body)), 201));
    for (const action of ['pause', 'resume', 'break', 'complete', 'end']) {
        router.post(`/sessions/:sessionId/${action}`, route((req, me) =>
            service.actOnSession(me, param(req, 'sessionId'), action, sessionActionSchema.parse(req.body ?? {}))));
    }

    router.get('/stats', route((req, me) => service.stats(me)));

    router.get('/preferences', route((req, me) => service.preferences(me)));
    router.put('/preferences', route((req, me) => service.savePreferences(me, preferencesSchema.parse(req.body))));

    router.get('/suggestions', route((req, me) => service.suggestions(me)));
    router.get('/plan', route((req, me) => service.plan(me)));
    router.post('/plan', route((req, me) => service.acceptPlanItem(me, planAcceptSchema.parse(req.body)), 201));
    router.post('/plan/dismissals', route((req, me) => service.dismissSuggestion(me, planDismissSchema.parse(req.body)), 201));
    router.delete('/plan/:itemId', route((req, me) => service.removePlanItem(me, param(req, 'itemId'))));

    // ---- Phase 2: companion, rewards, safety, cafe ----
    router.get('/companion', route((req, me) => companion.get(me)));
    router.get('/companion/options', route(() => companion.options()));
    router.patch('/companion', route((req, me) => companion.update(me, companionUpdateSchema.parse(req.body))));
    router.post('/companion/feed', route((req, me) => companion.feed(me, companionFeedSchema.parse(req.body))));
    router.post('/companion/rewards/claim', route((req, me) => companion.claimRewards(me)));
    router.get('/safety/blocks', route((req, me) => safety.list(me.studentId)));
    router.delete('/safety/blocks/:blockId', route((req, me) => safety.unblock(me.studentId, param(req, 'blockId'))));
    const requireCafe = () => {
        if (!cafe) throw new MochiWorldError(503, 'MOCHI_WORLD_CAFE_UNAVAILABLE', 'The study cafe is not available right now.');
        return cafe;
    };
    router.get('/cafe/map', route(() => requireCafe().publicMap()));
    // Voice preparation: membership only; no transport, no microphone.
    router.get('/cafe/tables/:tableId/voice', route((req, me) => (voice
        ? voice.membership(me.studentId, tableIdSchema.parse(req.params.tableId))
        : requireCafe().voiceMembership(me.studentId, tableIdSchema.parse(req.params.tableId)))));
    router.get('/voice/status', route(() => ({ available: Boolean(voice?.available) })));

    // ---- Personal room ----
    const requireRoom = () => room ?? (() => { throw new MochiWorldError(503, 'MOCHI_WORLD_UNAVAILABLE', 'Rooms are not available.'); })();
    router.get('/room', route((req, me) => requireRoom().get(me)));
    router.post('/room/items', route((req, me) => requireRoom().place(me, roomPlaceSchema.parse(req.body)), 201));
    router.put('/room/layout', route((req, me) => requireRoom().saveLayout(me, roomLayoutSaveSchema.parse(req.body))));

    // ---- Relaxation: daily word puzzle (no academic rewards) ----
    router.get('/word-puzzle', route((req, me) => words.today(me)));
    router.post('/word-puzzle/guesses', route((req, me) => words.guess(me, wordGuessSchema.parse(req.body))));
    router.patch('/room/items/:placementId', route((req, me) =>
        requireRoom().move(me, placementIdSchema.parse(req.params.placementId), roomMoveSchema.parse(req.body))));
    router.delete('/room/items/:placementId', route((req, me) =>
        requireRoom().remove(me, placementIdSchema.parse(req.params.placementId), roomRemoveSchema.parse(req.query))));

    // ---- Phase 3: AI learning library (works without AI except /generate) ----
    router.get('/library', route((req, me) => library.list(me)));
    router.post('/library', route((req, me) => library.create(me, libraryCreateSchema.parse(req.body)), 201));
    router.get('/library/:materialId', route((req, me) => library.get(me, param(req, 'materialId'))));
    router.patch('/library/:materialId', route((req, me) =>
        library.rename(me, param(req, 'materialId'), libraryRenameSchema.parse(req.body).title)));
    router.delete('/library/:materialId', route((req, me) => library.remove(me, param(req, 'materialId'))));
    router.post('/library/:materialId/generate', route((req, me) => {
        const controller = new AbortController();
        // Client went away before the response was sent: stop the AI call.
        req.res.on('close', () => { if (!req.res.writableFinished) controller.abort(); });
        return library.generate(me, param(req, 'materialId'), libraryGenerateSchema.parse(req.body).kind,
            { signal: controller.signal });
    }));

    // ---- Community learning library (explicit, voluntary sharing) ----
    router.get('/community', route((req, me) => community.browse(me, communityBrowseSchema.parse(req.query))));
    router.get('/community/courses', route(() => community.courses()));
    router.get('/community/mine', route((req, me) => community.mine(me)));
    router.get('/community/bookmarks', route((req, me) => community.bookmarks(me)));
    router.post('/community', route((req, me) => community.contribute(me, communityContributeSchema.parse(req.body)), 201));
    router.get('/community/:resourceId', route((req, me) => community.get(me, param(req, 'resourceId'))));
    router.patch('/community/:resourceId', route((req, me) =>
        community.update(me, param(req, 'resourceId'), communityUpdateSchema.parse(req.body))));
    router.delete('/community/:resourceId', route((req, me) => community.withdraw(me, param(req, 'resourceId'))));
    router.put('/community/:resourceId/vote', route((req, me) =>
        community.vote(me, param(req, 'resourceId'), communityVoteSchema.parse(req.body).helpful)));
    router.put('/community/:resourceId/bookmark', route((req, me) =>
        community.bookmark(me, param(req, 'resourceId'), communityBookmarkSchema.parse(req.body).bookmarked)));
    router.post('/community/:resourceId/reports', route((req, me) =>
        community.report(me, param(req, 'resourceId'), communityReportSchema.parse(req.body)), 201));
    router.post('/community/:resourceId/generate', route((req, me) => {
        const controller = new AbortController();
        req.res.on('close', () => { if (!req.res.writableFinished) controller.abort(); });
        return community.generate(me, param(req, 'resourceId'), libraryGenerateSchema.parse(req.body).kind, { signal: controller.signal });
    }));

    return router;
}
