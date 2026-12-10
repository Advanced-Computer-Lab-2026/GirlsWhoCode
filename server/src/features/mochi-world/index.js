import { createAcademicContext } from './academicContext.js';
import { createCafe } from './cafe/cafe.js';
import { attachCafeSocket } from './cafe/socket.js';
import { createSafetyService } from './companion/safety.js';
import { createCompanionService } from './companion/service.js';
import { createCompanionStore } from './companion/store.js';
import { createLibraryService } from './library/service.js';
import { createCommunityModeration, createCommunityService } from './library/community.js';
import { createMochiWorldRouter } from './router.js';
import { createMochiWorldService } from './service.js';
import { createRoomService } from './room/service.js';
import { createVoiceService } from './voice/voice.js';
import { createWordPuzzleService } from './words/service.js';

// Composition root for Mochi's World. One shared service instance backs both
// the REST router and the cafe socket, so focus sessions have one source of truth.
export function createMochiWorld({ allowedOrigins = (process.env.MOCHI_WORLD_SOCKET_ORIGINS ?? '')
    .split(',').map(s => s.trim()).filter(Boolean) } = {}) {
    let cafe = null;
    let voice = null;
    let io = null;
    const academic = createAcademicContext();
    const companionStore = createCompanionStore();
    const service = createMochiWorldService({ academic,
        onSessionChanged: (studentId, session) => cafe?.sessionChanged(studentId, session) });
    const companion = createCompanionService({ store: companionStore,
        onAppearanceChanged: (studentId, profile) => cafe?.appearanceChanged(studentId, profile) });
    const safety = createSafetyService({ store: companionStore,
        onBlocksChanged: (a, b) => cafe?.blocksChanged(a, b).catch(error => console.error('[mochi-world cafe]', error)) });
    cafe = createCafe({ phase1: service, companions: companion, safety, academic,
        onTableLeft: event => voice?.tableLeft(event) });
    voice = createVoiceService({ cafe });
    let community = null;
    const library = createLibraryService({ academic,
        onMaterialDeleted: (studentId, materialId) => community?.materialDeleted(studentId, materialId) });
    community = createCommunityService({ library });
    const moderation = createCommunityModeration();
    const room = createRoomService({ catalogue: companion.catalogue, points: studentId => companionStore.grants.totalPoints(studentId) });

    return {
        router: createMochiWorldRouter({ service, companion, safety, cafe, voice: voice.available ? voice : null, library, room, community, moderation, words: createWordPuzzleService() }),
        attach({ httpServer, sessionMiddleware }) {
            io = attachCafeSocket({ httpServer, sessionMiddleware, cafe, safety,
                voice: voice.available ? voice : null, allowedOrigins });
            return io;
        },
        // Mount before the auth routes on POST /api/auth/logout. After a
        // successful logout, that session's sockets and voice access end now.
        onLogout(req, res, next) {
            const sessionId = req.sessionID;
            res.on('finish', () => {
                if (res.statusCode < 400) io?.revokeSession(sessionId).catch(error => console.error('[mochi-world cafe]', error));
            });
            next();
        },
    };
}
