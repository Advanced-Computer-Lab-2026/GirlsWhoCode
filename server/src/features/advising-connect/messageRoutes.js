
import {spawn} from 'node:child_process';
import {Router, raw} from 'express';
import mongoose from 'mongoose';
import {z} from 'zod';

import {AdvisingConversation as C} from '../../models/AdvisingConversation.js';
import {AdvisingMessage as M} from '../../models/AdvisingConnect.js';
import {canAccessConversation} from './authorization.js';
import {encryptContent, decryptContent} from './encryption.js';
import {requireCsrfToken} from '../../middleware/csrfProtection.js';
import {Student} from '../../models/Student.js';
import {notify} from './notifications.js';
export {notify} from './notifications.js';

export const messages = Router();

export const error = (res, status, message) =>
    res.status(status).json({
        error: {
            code:
                status === 404
                    ? 'NOT_FOUND'
                    : status === 409
                        ? 'CONFLICT'
                        : 'INVALID_REQUEST',
            message
        }
    });

export const oid = v => mongoose.isObjectIdOrHexString(v);

// Conversation authorization
export async function conversation(req, res, next) {
    const c = oid(req.params.id)
        ? await C.findById(req.params.id).lean()
        : null;

    if (!await canAccessConversation(req.user, c)) {
        return error(res, 404, 'Conversation unavailable.');
    }

    req.conversation = c;
    next();
}

// Encryption context
const ctx = m => ({
    conversationId: String(m.conversationId),
    messageId: String(m._id),
    kind: m.kind
});

// Message response
const REFERENCE_MIME = 'application/vnd.advising.academic-reference+json';
const referenceLabels = {GRADUATION_PLAN:'Graduation plan', SCHEDULE:'Course schedule', PREFERENCES:'Course preferences', EXIT_EXAMS:'Exit exam requests'};
const view = m => {
    let text = m.kind === 'text' ? decryptContent(m.content, ctx(m)).toString('utf8') : null;
    let academicReference;
    if (m.kind === 'text' && m.mime === REFERENCE_MIME) {
        const payload = JSON.parse(text);
        text = payload.text;
        academicReference = payload.academicReference;
    }
    return {id:String(m._id), senderId:String(m.senderId), kind:m.kind, text,
        ...(academicReference ? {academicReference} : {}), replyTo:m.replyTo,
        createdAt:m.createdAt, deliveredAt:m.deliveredAt, readAt:m.readAt};
};

const prefix = '/conversations/:id';

// Rate limiting
const limits = new Map();

function throttle(req, res, next) {
    const now = Date.now();

    for (const [k, v] of limits) {
        if (v.until < now) {
            limits.delete(k);
        }
    }

    const k = req.user.id;

    const v = limits.get(k) || {
        until: now + 60000,
        count: 0
    };

    if (++v.count > 30) {
        return error(res, 429, 'Too many messages.');
    }

    limits.set(k, v);

    next();
}

// Retrieve and search messages
messages.get(
    prefix + '/messages',
    conversation,
    async (req, res) => {
        const q = String(req.query.q ?? '')
            .slice(0, 100)
            .toLowerCase();

        const filter = {
            conversationId: req.conversation._id
        };

        if (oid(req.query.before)) {
            filter._id = {
                $lt: req.query.before
            };
        }

        const rows = await M.find(filter)
            .sort({_id: -1})
            .limit(q ? 500 : 50)
            .lean();

        if (!await canAccessConversation(
            req.user,
            req.conversation
        )) {
            return error(
                res,
                404,
                'Conversation unavailable.'
            );
        }

        res.json({
            data: rows
                .map(view)
                .filter(
                    m => !q ||
                        m.text?.toLowerCase().includes(q) || referenceLabels[m.academicReference]?.toLowerCase().includes(q)
                )
                .reverse(),

            next: rows.at(-1)
                ? String(rows.at(-1)._id)
                : null
        });
    }
);

// Shared secure message sending
async function send(
    req,
    res,
    kind,
    content,
    mime,
    replyTo
) {
    const c = req.conversation;

    if (
        replyTo &&
        (
            !oid(replyTo) ||
            !await M.exists({
                _id: replyTo,
                conversationId: c._id
            })
        )
    ) {
        return error(res, 400, 'Invalid reply.');
    }

    const m = new M({
        conversationId: c._id,
        senderId: req.user.id,
        kind,
        mime,
        replyTo
    });

    // Encrypt content before storing it in MongoDB
    m.content = encryptContent(content, ctx(m));

    await mongoose.connection.transaction(
        async session => {
            if (!await canAccessConversation(req.user, c)) {
                throw Object.assign(
                    new Error('Conversation unavailable'),
                    {status: 403}
                );
            }

            await m.save({session});

            const advisor = req.user.actor === 'advisor';

            await C.updateOne(
                {_id: c._id},
                {
                    $inc: {
                        [
                            advisor
                                ? 'studentUnread'
                                : 'advisorUnread'
                        ]: 1
                    },
                    $set: {
                        lastSender:
                            advisor ? 'advisor' : 'student'
                    }
                },
                {session}
            );

            await notify(
                c,
                req.user.actor,
                m.kind === 'voice' ? 'VOICE' : 'MESSAGE',
                m._id,
                String(m._id),
                session
            );
        }
    );

    res.status(201).json({
        data: view(m)
    });
}

// Send text message
messages.post(
    prefix + '/messages',
    requireCsrfToken,
    conversation,
    throttle,
    async (req, res) => {
        const p = z.object({
            text: z.string().trim().max(4000),
            academicReference: z.enum(['GRADUATION_PLAN','SCHEDULE','PREFERENCES','EXIT_EXAMS']).optional(),
            replyTo: z.string().optional()
        })
            .strict()
            .refine(p => p.text.length > 0 || Boolean(p.academicReference))
            .safeParse(req.body);

        if (p.success && p.data.academicReference && req.user.actor !== 'advising_student') {
            return error(res, 403, 'Only students can share academic records.');
        }

        if (!p.success) {
            return error(res, 400, 'Invalid message.');
        }

        await send(
            req,
            res,
            'text',
            p.data.academicReference ? JSON.stringify({text:p.data.text,academicReference:p.data.academicReference}) : p.data.text,
            p.data.academicReference ? REFERENCE_MIME : undefined,
            p.data.replyTo
        );
    }
);

// ======================================================
// UPDATED: Secure audio validation with FFmpeg diagnostics
// ======================================================

async function validAudio(buffer) {
    return new Promise(resolve => {
        const MAX_DURATION = 61;
        const SAMPLE_RATE = 8000;
        const BYTES_PER_SAMPLE = 2;

        const MAX_BYTES =
            MAX_DURATION *
            SAMPLE_RATE *
            BYTES_PER_SAMPLE;

        let bytes = 0;
        let stderr = '';
        let finished = false;
        let timer;

        const proc = spawn(
    process.env.FFMPEG_PATH || 'ffmpeg',
            [
                '-v', 'error',
                '-nostdin',
                '-i', 'pipe:0',
                '-map', '0:a:0',
                '-t', '62',
                '-ac', '1',
                '-ar', String(SAMPLE_RATE),
                '-f', 's16le',
                'pipe:1'
            ],
            {
                stdio: ['pipe', 'pipe', 'pipe'],
                windowsHide: true
            }
        );

        // Prevent resolving the promise more than once
        const finish = result => {
            if (finished) return;

            finished = true;

            clearTimeout(timer);

            resolve(result);
        };

        // Preserve the existing validation timeout
        timer = setTimeout(() => {
            console.error(
                '[Advising Connect] Audio validation timed out.'
            );

            proc.kill();

            finish(false);
        }, 5000);

        // Measure decoded audio duration
        proc.stdout.on('data', chunk => {
            bytes += chunk.length;

            if (bytes > MAX_BYTES) {
                console.error(
                    '[Advising Connect] Voice note exceeds duration limit.'
                );

                proc.kill();

                finish(false);
            }
        });

        // Capture FFmpeg errors for debugging
        // Limit diagnostic output to 4000 characters
        proc.stderr.on('data', chunk => {
            if (stderr.length < 4000) {
                stderr += chunk.toString().slice(
                    0,
                    4000 - stderr.length
                );
            }
        });

        // Handle errors when writing audio to FFmpeg
        proc.stdin.on('error', err => {
            console.error(
                '[Advising Connect] Audio input error:',
                err.code
            );
        });

        // Handle FFmpeg execution errors
        proc.on('error', err => {
            console.error(
                '[Advising Connect] FFmpeg execution failed:',
                err.message
            );

            finish(false);
        });

        // Check the final decoding result
        proc.on('close', code => {
            if (finished) return;

            const duration =
                bytes /
                (SAMPLE_RATE * BYTES_PER_SAMPLE);

            const valid =
                code === 0 &&
                bytes > 0 &&
                bytes <= MAX_BYTES;

            console.log(
                '[Advising Connect] Audio validation:',
                {
                    exitCode: code,
                    inputBytes: buffer.length,
                    decodedBytes: bytes,
                    durationSeconds: duration,
                    valid
                }
            );

            if (!valid) {
                console.error(
                    '[Advising Connect] FFmpeg error:',
                    stderr || 'No error details returned.'
                );
            }

            finish(valid);
        });

        // Pass the uploaded audio directly to FFmpeg
        proc.stdin.end(buffer);
    });
}

// ======================================================
// Send secure voice note
// ======================================================

messages.post(
    prefix + '/voice',
    requireCsrfToken,
    conversation,
    throttle,

    raw({
        type: ['audio/webm', 'audio/ogg'],
        limit: '2mb'
    }),

    async (req, res) => {
        const b = req.body;

        const mime = req.get('content-type')
            ?.split(';')[0];

        // Validate buffer and actual file signature
        if (
            !Buffer.isBuffer(b) ||
            b.length < 16 ||
            !(
                (
                    mime === 'audio/webm' &&
                    b.subarray(0, 4).equals(
                        Buffer.from([
                            0x1a,
                            0x45,
                            0xdf,
                            0xa3
                        ])
                    )
                ) ||
                (
                    mime === 'audio/ogg' &&
                    b.subarray(0, 4).toString() === 'OggS'
                )
            )
        ) {
            return error(res, 400, 'Invalid audio.');
        }

        // Validate actual decoded audio and duration
        if (!await validAudio(b)) {
            return error(
                res,
                400,
                'Audio is invalid, too long, or audio validation is unavailable.'
            );
        }

        // Encrypt and store only after successful validation
        await send(
            req,
            res,
            'voice',
            b,
            mime
        );
    }
);

// Retrieve and decrypt voice note
messages.get(
    prefix + '/voice/:messageId',
    conversation,
    async (req, res) => {
        const m = oid(req.params.messageId)
            ? await M.findOne({
                _id: req.params.messageId,
                conversationId: req.conversation._id,
                kind: 'voice'
            }).lean()
            : null;

        if (
            !m ||
            !await canAccessConversation(
                req.user,
                req.conversation
            )
        ) {
            return error(
                res,
                404,
                'Voice note unavailable.'
            );
        }

        res.set({
            'Content-Type': m.mime,
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff'
        }).send(
            decryptContent(m.content, ctx(m))
        );
    }
);

// Delivery and read receipts
messages.post(
    prefix + '/receipts',
    requireCsrfToken,
    conversation,
    async (req, res) => {
        const p = z.object({
            ids: z.array(z.string()).max(50),
            read: z.boolean()
        })
            .strict()
            .safeParse(req.body);

        if (
            !p.success ||
            !p.data.ids.every(oid)
        ) {
            return error(
                res,
                400,
                'Invalid receipts.'
            );
        }

        const c = req.conversation;

        await mongoose.connection.transaction(
            async session => {
                const filter = {
                    conversationId: c._id,
                    _id: {
                        $in: p.data.ids
                    },
                    senderId: {
                        $ne: req.user.id
                    }
                };

                await M.updateMany(
                    {
                        ...filter,
                        deliveredAt: null
                    },
                    {
                        $set: {
                            deliveredAt: new Date()
                        }
                    },
                    {session}
                );

                if (p.data.read) {
                    const result = await M.updateMany(
                        {
                            ...filter,
                            readAt: null
                        },
                        {
                            $set: {
                                readAt: new Date()
                            }
                        },
                        {session}
                    );

                    await C.updateOne(
                        {_id: c._id},
                        {
                            $inc: {
                                [
                                    req.user.actor === 'advisor'
                                        ? 'advisorUnread'
                                        : 'studentUnread'
                                ]: -result.modifiedCount
                            }
                        },
                        {session}
                    );
                }
            }
        );

        res.json({
            data: true
        });
    }
);

// Typing indicators
const typing = new Map();

messages.post(
    prefix + '/typing',
    requireCsrfToken,
    conversation,
    (req, res) => {
        for (const [k, v] of typing) {
            if (v < Date.now()) {
                typing.delete(k);
            }
        }

        typing.set(
            `${req.params.id}:${req.user.actor}`,
            Date.now() + 5000
        );

        res.json({
            data: true
        });
    }
);

messages.get(
    prefix + '/typing',
    conversation,
    (req, res) => {
        res.json({
            data: (
                typing.get(
                    `${req.params.id}:${
                        req.user.actor === 'advisor'
                            ? 'advising_student'
                            : 'advisor'
                    }`
                ) || 0
            ) > Date.now()
        });
    }
);
