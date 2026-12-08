import { MochiConversation } from '../../../models/MochiConversation.js';

export const HISTORY_PAGE_SIZE = 20;
export const MAX_STORED_MESSAGES = 200;
export const MAX_CONVERSATION_BYTES = 4 * 1024 * 1024;

export const mochiHistoryRepository = {
    create(ownerId) {
        return MochiConversation.create({ ownerId });
    },
    list(ownerId, cursor) {
        const filter = { ownerId };
        if (cursor) {
            filter.$or = [
                { updatedAt: { $lt: cursor.updatedAt } },
                { updatedAt: cursor.updatedAt, _id: { $lt: cursor.id } },
            ];
        }
        return MochiConversation.find(filter)
            .select('_id createdAt updatedAt')
            .sort({ updatedAt: -1, _id: -1 })
            .limit(HISTORY_PAGE_SIZE + 1)
            .lean();
    },
    findOwned(ownerId, conversationId) {
        return MochiConversation.findOne({ ownerId, _id: conversationId }).lean();
    },
    appendIfCurrent(ownerId, conversationId, previousRevision, { entry, updatedAt, historyRevision }) {
        const messages = { $concatArrays: [{ $ifNull: ['$messages', []] }, { $literal: [entry] }] };
        const change = { messages, updatedAt: { $literal: updatedAt }, historyRevision: { $literal: historyRevision } };

        // The size predicate measures the exact candidate BSON document, including existing
        // fields and the internal entry metadata. The revision protects the duplicate check.
        return MochiConversation.collection.updateOne({
            _id: conversationId,
            ownerId,
            historyRevision: previousRevision ?? { $exists: false },
            $expr: {
                $and: [
                    { $lte: [{ $size: messages }, MAX_STORED_MESSAGES] },
                    { $lte: [{ $bsonSize: { $mergeObjects: ['$$ROOT', change] } }, MAX_CONVERSATION_BYTES] },
                ],
            },
        }, [{ $set: change }]);
    },
};
