import { Server } from 'socket.io';
import { z } from 'zod';
import { requireFeatureUser } from '../../../middleware/requireFeatureUser.js';
import { MochiWorldError } from '../service.js';
import { REPORT_REASONS } from '../companion/safety.js';
import { CafeError } from './cafe.js';
import { createRateLimiter, DEFAULT_LIMITS } from './rateLimit.js';

export const SOCKET_PATH = '/api/mochi-world/socket';
const STUDENT_ACTORS = new Set(['normal_student', 'advising_student']);
const REVALIDATE_MS = 5 * 60_000;
const MAX_STRIKES = 40;

const participantId = z.string().regex(/^[A-Za-z0-9_-]{6,32}$/);
const schemas = {
    move: z.strictObject({ x: z.number().int(), y: z.number().int() }),
    tableId: z.strictObject({ tableId: z.string().regex(/^[a-z0-9-]{1,40}$/) }),
    configure: z.strictObject({ mode: z.enum(['OPEN', 'COURSE', 'PRIVATE']), courseOfferingId: z.string().regex(/^[a-f\d]{24}$/i).nullable().optional() }),
    participant: z.strictObject({ participantId }),
    focus: z.strictObject({ plannedMinutes: z.number().int().min(5).max(180) }),
    report: z.strictObject({ participantId, reason: z.enum(REPORT_REASONS), details: z.string().max(500).optional() }),
    empty: z.strictObject({}),
};

// Reuse the exact REST authorisation (requireFeatureUser). The session is
// re-read from the session store first, so a logged-out (destroyed) session
// is rejected even though the socket still holds its handshake copy.
async function resolveIdentity(request) {
    if (!request.session) return null;
    const reloaded = await new Promise(resolve => request.session.reload(error => resolve(!error)));
    if (!reloaded) return null;
    return new Promise((resolve, reject) => {
        const res = { set() {}, status: () => ({ json: () => resolve(null) }) };
        requireFeatureUser(request, res, error => (error ? reject(error) : resolve(request.user)));
    });
}

export function sameOriginAllowed(req, allowedOrigins = []) {
    const origin = req.headers.origin;
    if (!origin) return false;
    try {
        const url = new URL(origin);
        return url.host === req.headers.host || allowedOrigins.includes(url.origin);
    } catch {
        return false;
    }
}

function toError(error) {
    if (error instanceof CafeError) return { code: error.code, message: error.message };
    if (error instanceof MochiWorldError) return { code: error.code, message: error.message };
    if (error?.name === 'ZodError') return { code: 'INVALID_PAYLOAD', message: 'The request was not valid.' };
    console.error('[mochi-world cafe]', error);
    return { code: 'INTERNAL_ERROR', message: "Mochi's World could not complete that action." };
}

/**
 * Attach the cafe to an HTTP server. Uses the existing express-session
 * middleware so the socket is authenticated by the same session cookie.
 */
export function attachCafeSocket({ httpServer, sessionMiddleware, cafe, safety, voice = null, allowedOrigins = [],
    limits = DEFAULT_LIMITS, revalidateMs = REVALIDATE_MS, identityResolver = resolveIdentity }) {
    const io = new Server(httpServer, {
        path: SOCKET_PATH,
        serveClient: false,
        maxHttpBufferSize: 4096,
        // Cookie-authenticated sockets must reject cross-site pages.
        allowRequest: (req, callback) => callback(null, sameOriginAllowed(req, allowedOrigins)),
    });
    io.engine.use(sessionMiddleware);

    io.use(async (socket, next) => {
        try {
            const user = await identityResolver(socket.request);
            if (!user || !STUDENT_ACTORS.has(user.actor) || !user.studentId) return next(new Error('UNAUTHORIZED'));
            socket.data.identity = { id: user.id, studentId: user.studentId, actor: user.actor };
            socket.data.sessionId = socket.request.sessionID;
            next();
        } catch {
            next(new Error('UNAUTHORIZED'));
        }
    });

    cafe.setEmitter((studentId, event, payload) => io.to(`student:${studentId}`).emit(event, payload));

    io.on('connection', socket => {
        const identity = socket.data.identity;
        const studentId = identity.studentId;
        const limiter = createRateLimiter(limits);
        let strikes = 0;
        socket.join(`student:${studentId}`);
        if (socket.data.sessionId) socket.join(`session:${socket.data.sessionId}`);

        async function revalidate() {
            const user = await identityResolver(socket.request).catch(() => null);
            if (!user || user.studentId !== studentId || !STUDENT_ACTORS.has(user.actor)) {
                socket.emit('cafe:session-ended', { message: 'Please sign in again.' });
                socket.disconnect(true);
                throw new CafeError('UNAUTHORIZED', 'Please sign in again.');
            }
        }
        const timer = setInterval(() => revalidate().catch(() => {}), revalidateMs);
        timer.unref?.();

        const on = (event, kind, schema, handler, { recheck = false } = {}) => socket.on(event, async (payload, ack) => {
            const reply = typeof ack === 'function' ? ack : () => {};
            if (!limiter.take(kind)) {
                strikes += 1;
                if (strikes > MAX_STRIKES) socket.disconnect(true);
                return reply({ ok: false, error: { code: 'RATE_LIMITED', message: 'Slow down a little.' } });
            }
            try {
                const input = schema.parse(payload ?? {});
                if (recheck) await revalidate();
                reply({ ok: true, data: await handler(input) });
            } catch (error) {
                reply({ ok: false, error: toError(error) });
            }
        });

        on('cafe:enter', 'action', schemas.empty, async () => {
            // A repeated enter on the same socket re-sends state without
            // counting the socket twice.
            if (socket.data.entered) return { snapshot: cafe.snapshotFor(studentId), resumed: true };
            const result = await cafe.enter(identity);
            socket.data.entered = true;
            return result;
        }, { recheck: true });
        on('cafe:leave', 'action', schemas.empty, async () => {
            socket.data.entered = false;
            const result = cafe.leave(studentId);
            io.to(`student:${studentId}`).emit('cafe:left', {});
            for (const other of await io.in(`student:${studentId}`).fetchSockets()) other.data.entered = false;
            return result;
        });
        on('cafe:move', 'move', schemas.move, input => cafe.move(studentId, input));
        on('table:join', 'action', schemas.tableId, input => cafe.joinTable(studentId, input.tableId), { recheck: true });
        on('table:leave', 'action', schemas.empty, () => cafe.leaveTable(studentId));
        on('table:configure', 'action', schemas.configure, input => cafe.configureTable(studentId, input), { recheck: true });
        on('table:invite', 'action', schemas.participant, input => cafe.invite(studentId, input.participantId));
        on('table:focus:start', 'action', schemas.focus, input => cafe.startSharedFocus(studentId, input), { recheck: true });
        on('table:focus:join', 'action', schemas.empty, () => cafe.joinSharedFocus(studentId), { recheck: true });
        on('table:voice:membership', 'action', schemas.tableId, input => (voice
            ? voice.membership(studentId, input.tableId) : cafe.voiceMembership(studentId, input.tableId)));
        // Phase 3: short-lived LiveKit token for the caller's current table only.
        on('table:voice:token', 'action', schemas.tableId, input => {
            if (!voice) throw new CafeError('VOICE_NOT_CONFIGURED', 'Voice chat is not available.');
            return voice.issueToken(studentId, input.tableId);
        }, { recheck: true });
        on('safety:block', 'safety', schemas.participant,
            input => safety.block(studentId, cafe.resolveTarget(input.participantId)), { recheck: true });
        on('safety:report', 'safety', schemas.report, input => {
            const target = cafe.resolveTarget(input.participantId);
            return safety.report(studentId, target, { reason: input.reason, details: input.details,
                tableId: cafe._debug.participants.get(studentId)?.tableId ?? null });
        }, { recheck: true });

        socket.on('disconnect', () => {
            clearInterval(timer);
            if (socket.data.entered) cafe.disconnect(studentId);
        });
    });

    // Called after a successful logout: end every socket of that session now
    // (no grace period) and, if the student has no other live session, remove
    // them from the cafe, which also revokes their table voice access.
    io.revokeSession = async sessionId => {
        if (!sessionId) return;
        const sockets = await io.in(`session:${sessionId}`).fetchSockets();
        const students = new Set(sockets.map(s => s.data.identity?.studentId).filter(Boolean));
        for (const s of sockets) {
            s.data.entered = false;
            s.emit('cafe:session-ended', { message: 'You signed out.' });
            s.disconnect(true);
        }
        for (const studentId of students) {
            const remaining = await io.in(`student:${studentId}`).fetchSockets();
            if (!remaining.some(s => s.data.entered)) cafe.leave(studentId);
        }
    };
    return io;
}
