import { academicCards } from './academicCards.js';
import { isDeepStrictEqual } from 'node:util';
import mongoose from 'mongoose';
import { MOCHI_CONVERSATION_TITLE } from '../../../models/MochiConversation.js';
import { messageSchema, MOCHI_LIMITS, objectIdSchema, pendingActionSchema } from '../contracts.js';
import { appendOptionsSchema, cursorSchema, provenanceSchema } from './schemas.js';
import {
    HISTORY_PAGE_SIZE, MAX_CONVERSATION_BYTES, MAX_STORED_MESSAGES, mochiHistoryRepository,
} from './repository.js';

const { ObjectId, BSON } = mongoose.mongo;

function fail(status, code, message) {
    throw Object.assign(new Error(message), { status, code });
}

function validateOwner(ownerId) {
    if (!objectIdSchema.safeParse(ownerId).success) {
        fail(401, 'UNAUTHENTICATED', 'Please sign in with an active account.');
    }
    return new ObjectId(ownerId);
}

function toSummary(conversation) {
    return {
        id: String(conversation._id),
        title: MOCHI_CONVERSATION_TITLE,
        createdAt: conversation.createdAt.toISOString(),
        updatedAt: conversation.updatedAt.toISOString(),
    };
}

function decodeCursor(cursor) {
    if (cursor === undefined) return undefined;
    if (cursorSchema.safeParse(cursor).success) {
        const text = Buffer.from(cursor, 'base64url').toString('utf8');
        const [date, id, extra] = text.split('|');
        const updatedAt = new Date(date);
        if (extra === undefined && objectIdSchema.safeParse(id).success
            && Number.isFinite(updatedAt.getTime()) && updatedAt.toISOString() === date
            && Buffer.from(text).toString('base64url') === cursor) {
            return { updatedAt, id: new ObjectId(id) };
        }
    }
    fail(400, 'VALIDATION_ERROR', 'Invalid conversation cursor.');
}

// Card data in the shared schema is open-ended. Accept only plain JSON at the
// storage boundary so BSON classes, accessors and circular data cannot enter it.
function isJsonData(root) {
    const pending = [root];
    const seen = new Set();
    while (pending.length) {
        const value = pending.pop();
        if (value === null || typeof value === 'string' || typeof value === 'boolean' || Number.isFinite(value)) continue;
        if (typeof value !== 'object' || seen.has(value)) return false;
        const prototype = Object.getPrototypeOf(value);
        if (!Array.isArray(value) && prototype !== Object.prototype && prototype !== null) return false;
        seen.add(value);
        for (const [key, descriptor] of Object.entries(Object.getOwnPropertyDescriptors(value))) {
            if (key.includes('\0') || !Object.hasOwn(descriptor, 'value')) return false;
            pending.push(descriptor.value);
        }
    }
    return true;
}

function sameEntry(saved, wanted) {
    return saved.requestId === wanted.requestId
        && isDeepStrictEqual(saved.provenance, wanted.provenance)
        && isDeepStrictEqual(saved.message, { ...wanted.message, createdAt: saved.message.createdAt });
}

async function permits(check, context) {
    try {
        return (await check?.(context)) === true;
    } catch {
        return false;
    }
}

export function createMochiHistoryService({
    repository = mochiHistoryRepository,
    revalidatePermission,
    readCurrentAction,
    includeProtectedAgentHistory = true,
    includeAgentProvenance = false,
    renderActionContent,
} = {}) {
    async function readOwned(ownerId, conversationId) {
        const owner = validateOwner(ownerId);
        if (!objectIdSchema.safeParse(conversationId).success) {
            fail(400, 'VALIDATION_ERROR', 'Invalid conversation ID.');
        }
        const id = new ObjectId(conversationId);
        const record = await repository.findOwned(owner, id);
        if (!record) fail(404, 'NOT_FOUND', 'Conversation not found.');
        return record;
    }

    async function currentAction(context, snapshot) {
        if (!snapshot) return null;
        try {
            const fresh = pendingActionSchema.safeParse(await readCurrentAction?.({ ...context, actionId: snapshot.id }));
            if (!fresh.success || fresh.data.id !== snapshot.id || fresh.data.type !== snapshot.type) return null;
            if (fresh.data.status === 'PENDING' && (snapshot.status !== 'PENDING'
                || Math.min(Date.parse(snapshot.expiresAt), Date.parse(fresh.data.expiresAt)) <= Date.now())) return null;
            return fresh.data;
        } catch {
            return null;
        }
    }

    async function replay(record, entry, { forAgent = false, permissionCache = new Map() } = {}) {
        const provenance = provenanceSchema.safeParse(entry?.provenance);
        if (!provenance.success) return null;
        const context = { ownerId: String(record.ownerId), conversationId: String(record._id) };
        if (provenance.data.kind === 'protected') {
            if (forAgent && !includeProtectedAgentHistory) return null;
            for (const reference of provenance.data.references) {
                const key = JSON.stringify([context.ownerId, context.conversationId, reference]);
                if (!permissionCache.has(key)) permissionCache.set(key,
                    permits(revalidatePermission, { ...context, reference, requestCache: permissionCache }));
                if (!await permissionCache.get(key)) return null;
            }
        }
        const parsed = messageSchema.safeParse(entry.message);
        if (!parsed.success) return null;
        const { id, role, content, createdAt, pendingAction } = parsed.data;
        if (forAgent) {
            // Action previews and outcomes are never authoritative academic context.
            // Production callers opt into provenance on this internal-only DTO.
            if (includeAgentProvenance && (pendingAction || provenance.data.references?.some(ref => ref.resource === 'mochi-pending-action'))) return null;
            return { id, role, content, createdAt, ...(includeAgentProvenance ? { provenance: provenance.data } : {}) };
        }
        // Cards are sanitized only after current permission checks succeed.
        const freshAction = await currentAction(context, pendingAction);
        if (pendingAction && renderActionContent && !freshAction) return null;
        return { id, role, content: freshAction && renderActionContent ? renderActionContent(freshAction) : content,
            createdAt, cards: role === 'assistant' && !pendingAction ? academicCards(parsed.data.cards, provenance.data) : [], pendingAction: freshAction };
    }

    return {
        async createConversation(ownerId) {
            return { ...toSummary(await repository.create(validateOwner(ownerId))), messages: [] };
        },

        async listConversations(ownerId, { cursor } = {}) {
            const records = await repository.list(validateOwner(ownerId), decodeCursor(cursor));
            const conversations = records.slice(0, HISTORY_PAGE_SIZE).map(toSummary);
            const last = conversations.at(-1);
            const nextCursor = records.length > HISTORY_PAGE_SIZE
                ? Buffer.from(`${last.updatedAt}|${last.id}`).toString('base64url')
                : null;
            return { conversations, nextCursor };
        },

        async getConversation(ownerId, conversationId) {
            const record = await readOwned(ownerId, conversationId);
            const messages = [];
            const permissionCache = new Map();
            for (const entry of record.messages ?? []) {
                const visible = await replay(record, entry, { permissionCache });
                if (visible) messages.push(visible);
            }
            return { ...toSummary(record), messages };
        },

        async getAuthorizedAgentContext(ownerId, conversationId, { skipMessages = false, maxMessages = MOCHI_LIMITS.MAX_HISTORY_MESSAGES, maxEntriesToScan = Infinity } = {}) {
            const record = await readOwned(ownerId, conversationId);
            if (skipMessages) return []; // Independent read: verify ownership, do not load unrelated protected context.
            const messages = [];
            const permissionCache = new Map();
            for (let index = (record.messages?.length ?? 0) - 1, scanned = 0; index >= 0 && scanned < maxEntriesToScan; index -= 1, scanned += 1) {
                const visible = await replay(record, record.messages[index], { forAgent: true, permissionCache });
                if (visible) messages.push(visible);
                if (messages.length >= Math.min(maxMessages, MOCHI_LIMITS.MAX_HISTORY_MESSAGES)) break;
            }
            return messages.reverse();
        },

        async appendMessage(ownerId, conversationId, message, options) {
            let record = await readOwned(ownerId, conversationId);
            const parsedOptions = appendOptionsSchema.safeParse(options);
            const parsed = isJsonData(message) ? messageSchema.safeParse(message) : null;
            if (!parsed?.success || !parsedOptions.success) {
                fail(400, 'VALIDATION_ERROR', 'Invalid conversation message or history metadata.');
            }
            const entry = { ...parsedOptions.data, message: { ...parsed.data, id: parsed.data.id.toLowerCase() } };
            const storageLimit = () => fail(409, 'CONVERSATION_LIMIT_REACHED', 'This conversation is full. Start a new conversation to continue.');
            for (let attempt = 0; attempt < 12; attempt += 1) {
                const entries = record.messages ?? [];
                const duplicate = entries.find(item => item.message?.id?.toLowerCase() === entry.message.id
                    || (item.requestId === entry.requestId && item.message?.role === entry.message.role));
                if (duplicate) {
                    if (!sameEntry(duplicate, entry)) fail(409, 'MESSAGE_CONFLICT', 'This message or request ID was already used.');
                    return replay(record, duplicate);
                }
                // Avoid constructing an oversized command for an entry that cannot fit by itself.
                if (entries.length >= MAX_STORED_MESSAGES
                    || (attempt === 0 && BSON.calculateObjectSize(entry) >= MAX_CONVERSATION_BYTES)) storageLimit();
                const saved = await repository.appendIfCurrent(record.ownerId, record._id, record.historyRevision, {
                    entry,
                    historyRevision: new ObjectId(),
                    updatedAt: new Date(Math.max(Date.now(), record.updatedAt.getTime() + 1)),
                });
                if (saved.matchedCount === 1) return replay(record, entry);

                const latest = await readOwned(ownerId, conversationId);
                if (String(latest.historyRevision) === String(record.historyRevision)) storageLimit();
                record = latest;
            }
            fail(409, 'CONVERSATION_BUSY', 'The conversation is busy. Retry with the same request ID.');
        },
    };
}

export const {
    createConversation, listConversations, getConversation, getAuthorizedAgentContext, appendMessage,
} = createMochiHistoryService();
