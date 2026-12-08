import mongoose from 'mongoose';

export const MOCHI_CONVERSATION_TITLE = 'New conversation';

const historyEntrySchema = new mongoose.Schema({
    requestId: { type: String, required: true },
    message: { type: mongoose.Schema.Types.Mixed, required: true },
    provenance: { type: mongoose.Schema.Types.Mixed, required: true },
}, { _id: false, strict: 'throw' });

const mochiConversationSchema = new mongoose.Schema({
    ownerId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        immutable: true,
    },
    title: {
        type: String,
        required: true,
        default: MOCHI_CONVERSATION_TITLE,
        enum: [MOCHI_CONVERSATION_TITLE],
        immutable: true,
    },
    messages: { type: [historyEntrySchema], default: [] },
    historyRevision: mongoose.Schema.Types.ObjectId,
}, { timestamps: true, strict: 'throw' });

mochiConversationSchema.index({ ownerId: 1, updatedAt: -1, _id: -1 });

export const MochiConversation = mongoose.model('MochiConversation', mochiConversationSchema);
