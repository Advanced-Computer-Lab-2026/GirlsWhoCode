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
    let indexesReady;
    return Object.freeze({
        async claim(identity) {
            // Await index creation before accepting turns; fail closed if it cannot be built.
            await (indexesReady ??= (async () => {
                await model.init();
                // Some deployment modes disable automatic indexes. This invariant is mandatory.
                await model.createIndexes();
            })());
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
                if (!existing) throw Object.assign(new Error('Another message is running in this conversation. Wait for it to finish.'), { status: 409, code: 'CONVERSATION_BUSY' });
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
