import mongoose from 'mongoose';

// A deterministic request key uses MongoDB's built-in unique _id index.
// No TTL: forgetting a request would allow the same ID to execute again.
const schema = new mongoose.Schema({
    _id: { type: String, required: true },
    ownerId: { type: mongoose.Schema.Types.ObjectId, required: true, immutable: true },
    conversationId: { type: mongoose.Schema.Types.ObjectId, required: true, immutable: true },
    requestId: { type: String, required: true, immutable: true },
    fingerprint: { type: String, required: true, immutable: true },
    userMessageId: { type: String, required: true, immutable: true },
    assistantMessageId: { type: String, required: true, immutable: true },
    status: { type: String, enum: ['RUNNING', 'SUCCEEDED', 'FAILED'], required: true },
}, { timestamps: true, strict: 'throw' });

schema.index({ ownerId: 1, conversationId: 1 }, {
    unique: true, partialFilterExpression: { status: 'RUNNING' }, name: 'one_running_mochi_turn',
});

export const MochiChatRequest = mongoose.model('MochiChatRequest', schema);
