import { Router } from 'express';
import mongoose from 'mongoose';

import { Student } from '../../models/Student.js';
import { User } from '../../models/User.js';

import {
    requireFeatureUser,
    requireFeatureActors
} from '../../middleware/requireFeatureUser.js';

import {
    requireCsrfToken
} from '../../middleware/csrfProtection.js';

import {
    canAccessConversation
} from './authorization.js';

import {
    AdvisingConversation as Conversation
} from '../../models/AdvisingConversation.js';
import {
    conversationSummary
} from './conversationPolicy.js';

import { messages } from './messageRoutes.js';
import { workflows } from './workflowRoutes.js';

export const advisingConnectRouter = Router();

const r = advisingConnectRouter;

const fail = (res, status, code, message) =>
    res.status(status).json({
        error: {
            code,
            message
        }
    });

// Authentication and stakeholder authorization
r.use(
    requireFeatureUser,
    requireFeatureActors('advisor', 'advising_student')
);

// Register messaging and voice-note routes
r.use(messages);

// Register office hours, appointments,
// calendar synchronization and follow-up tasks
r.use(workflows);


// ==========================================
// CREATE CONVERSATION
// ==========================================

r.post(
    '/conversations',
    requireCsrfToken,
    requireFeatureActors('advising_student'),
    async (req, res) => {

        const student = await Student.findOne({
            _id: req.user.studentId,
            userId: req.user.id,
            studentType: 'ADVISING',
            enrollmentStatus: 'active'
        }).lean();

        if (!student?.assignedAdvisorId) {
            return fail(
                res,
                409,
                'NO_ADVISOR',
                'No assigned advisor is available.'
            );
        }

        const filter = {
            studentId: student._id,
            advisorId: student.assignedAdvisorId
        };

        if (!await canAccessConversation(req.user, filter)) {
            return fail(
                res,
                403,
                'FORBIDDEN',
                'Conversation unavailable.'
            );
        }

        // Ensure the unique index exists before
        // allowing concurrent upserts.
        await Conversation.createIndexes();

        let c;

        try {
            c = await Conversation.findOneAndUpdate(
                filter,
                {
                    $setOnInsert: filter
                },
                {
                    upsert: true,
                    new: true,
                    setDefaultsOnInsert: true,
                    timestamps: false
                }
            ).lean();

        } catch (e) {

            if (e.code !== 11000) {
                throw e;
            }

            c = await Conversation.findOne(filter).lean();
        }

        if (!await canAccessConversation(req.user, c)) {
            return fail(
                res,
                403,
                'FORBIDDEN',
                'Conversation unavailable.'
            );
        }

        res.json({
            data: conversationSummary(c, req.user)
        });
    }
);


// ==========================================
// GET ALL AUTHORIZED CONVERSATIONS
// ==========================================

r.get('/conversations', async (req, res) => {

    const actor = req.user;

    const filter =
        actor.actor === 'advisor'
            ? { advisorId: actor.id }
            : { studentId: actor.studentId };

    const rows = await Conversation.find(filter)
        .sort({
            advisorPinned: -1,
            updatedAt: -1,
            _id: -1
        })
        .lean();

    const data = [];

    for (const c of rows) {

        if (!await canAccessConversation(actor, c)) {
            continue;
        }

        const student = await Student.findById(c.studentId)
            .select('userId studentNumber')
            .lean();

        const peer = await User.findOne({
            _id:
                actor.actor === 'advisor'
                    ? student?.userId
                    : c.advisorId,

            accountStatus: 'ACTIVE'
        })
            .select('fullName')
            .lean();

        if (peer && await canAccessConversation(actor, c)) {

            data.push({
                ...conversationSummary(c, actor),
                peerName: peer.fullName
            });
        }
    }

    res.json({ data });
});


// ==========================================
// GET SPECIFIC CONVERSATION
// ==========================================

r.get('/conversations/:id', async (req, res) => {

    const c = mongoose.isObjectIdOrHexString(req.params.id)
        ? await Conversation.findById(req.params.id).lean()
        : null;

    if (!await canAccessConversation(req.user, c)) {

        return fail(
            res,
            404,
            'NOT_FOUND',
            'Conversation unavailable.'
        );
    }

    res.json({
        data: conversationSummary(c, req.user)
    });
});


// ==========================================
// PIN / UNPIN CONVERSATION
// ==========================================

r.patch(
    '/conversations/:id/pin',
    requireCsrfToken,
    requireFeatureActors('advisor'),
    async (req, res) => {

        if (typeof req.body?.pinned !== 'boolean') {

            return fail(
                res,
                400,
                'VALIDATION_ERROR',
                'Pinned must be a boolean.'
            );
        }

        const c = mongoose.isObjectIdOrHexString(req.params.id)
            ? await Conversation.findById(req.params.id).lean()
            : null;

        if (!await canAccessConversation(req.user, c)) {

            return fail(
                res,
                404,
                'NOT_FOUND',
                'Conversation unavailable.'
            );
        }

        const updated = await Conversation.findOneAndUpdate(
            {
                _id: c._id,
                advisorId: req.user.id
            },
            {
                $set: {
                    advisorPinned: req.body.pinned
                }
            },
            {
                new: true,
                timestamps: false
            }
        ).lean();

        if (!await canAccessConversation(req.user, updated)) {

            return fail(
                res,
                404,
                'NOT_FOUND',
                'Conversation unavailable.'
            );
        }

        res.json({
            data: conversationSummary(updated, req.user)
        });
    }
);