import { createHash } from 'node:crypto';
import mongoose from 'mongoose';
import { MochiChatRequest } from '../../../models/MochiChatRequest.js';

const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

export function requestIdentity({ context, requestId, message, pageContext }) {
    const ownerId = context.id.toLowerCase();
    const conversationId = context.conversationId.toLowerCase();
    return {
        _id: hash([ownerId, conversationId, requestId]),
        ownerId, conversationId, requestId,
        fingerprint: hash([context.actor, context.studentId ?? null, message, pageContext?.pathname ?? null]),
    };
}

export function createChatRequestStore({ model = MochiChatRequest } = {}) {
    return Object.freeze({
        async claim(identity) {
            const record = {
                ...identity,
                userMessageId: new mongoose.Types.ObjectId().toHexString(),
                assistantMessageId: new mongoose.Types.ObjectId().toHexString(),
                status: 'RUNNING',
            };
            try {
                await model.create(record);
                return { acquired: true, record };
            } catch (error) {
                if (error?.code !== 11000) throw error;
                const existing = await model.findById(identity._id).lean();
                if (!existing) throw new Error('Request claim could not be verified.');
                return { acquired: false, record: existing };
            }
        },
        async finish(id, status) {
            if (status !== 'SUCCEEDED' && status !== 'FAILED') throw new TypeError('Invalid terminal state.');
            const result = await model.updateOne({ _id: id, status: 'RUNNING' }, { $set: { status } });
            if (result.matchedCount !== 1) throw new Error('Request state could not be verified.');
        },
    });
}
