import { cardsForPreviewPrompt, previewPrompts } from './cards/previewFixtures.js';

const PREVIEW_CONVERSATION_ID = '507f1f77bcf86cd799439011';

function previewId() {
    return Array.from(crypto.getRandomValues(new Uint8Array(12)), byte =>
        byte.toString(16).padStart(2, '0')).join('');
}

export function buildPreviewResponse(prompt = '') {
    const cards = cardsForPreviewPrompt(prompt);
    return {
        data: {
            conversationId: PREVIEW_CONVERSATION_ID,
            message: {
                id: previewId(),
                role: 'assistant',
                content: cards.length
                    ? 'Here is a fictional example for this development preview.'
                    : 'This is a preview reply. In the live assistant, you’ll be able to ask about your academic workspace and get answers based on your access.',
                cards,
                pendingAction: null,
                createdAt: new Date().toISOString(),
            },
        },
    };
}

export async function sendPreviewMessage(_conversationId, request, { signal } = {}) {
    if (!import.meta.env?.DEV || !import.meta.hot) {
        throw new Error('Mochi preview is available only in development.');
    }
    signal?.throwIfAborted();
    await new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
            signal?.removeEventListener('abort', abort);
            resolve();
        }, 450);
        function abort() {
            clearTimeout(timer);
            reject(signal.reason);
        }
        signal?.addEventListener('abort', abort, { once: true });
    });
    return buildPreviewResponse(request?.message).data;
}

function missingConversation() {
    return Object.assign(new Error('Conversation not found.'), { response: { status: 404 } });
}

export function createPreviewHistoryTransport({ respond = sendPreviewMessage } = {}) {
    const conversations = new Map();
    for (let index = 0; index < 21; index += 1) {
        const id = previewId();
        const timestamp = new Date(Date.UTC(2026, 11, 6, 12, index)).toISOString();
        conversations.set(id, {
            id, title: 'New conversation', createdAt: timestamp, updatedAt: timestamp,
            messages: [{
                ...buildPreviewResponse(previewPrompts[index % previewPrompts.length]).data.message,
                content: `Sample conversation ${index + 1}. This preview contains synthetic text.`,
                createdAt: timestamp,
            }],
        });
    }
    const completed = new Map();
    const sorted = () => [...conversations.values()]
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || b.id.localeCompare(a.id));

    return {
        async create({ signal } = {}) {
            signal?.throwIfAborted();
            const id = previewId();
            const timestamp = new Date().toISOString();
            const conversation = { id, title: 'New conversation', createdAt: timestamp, updatedAt: timestamp, messages: [] };
            conversations.set(id, conversation);
            completed.set(id, new Map());
            return conversation;
        },
        async list({ cursor, signal } = {}) {
            signal?.throwIfAborted();
            const [date, id] = cursor ? atob(cursor.replaceAll('-', '+').replaceAll('_', '/')).split('|') : [];
            const rows = sorted().filter(row => !date || row.updatedAt < date || (row.updatedAt === date && row.id < id));
            const page = rows.slice(0, 20);
            const last = page.at(-1);
            return {
                conversations: page.map(({ id, title, createdAt, updatedAt }) => ({ id, title, createdAt, updatedAt })),
                nextCursor: rows.length > 20
                    ? btoa(`${last.updatedAt}|${last.id}`).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
                    : null,
            };
        },
        async get(id, { signal } = {}) {
            signal?.throwIfAborted();
            const conversation = conversations.get(id);
            if (!conversation) throw missingConversation();
            return conversation;
        },
        async send(id, request, { signal, requestId } = {}) {
            const reply = await respond(id, request, { signal });
            signal?.throwIfAborted();
            const previous = conversations.get(id);
            if (!previous) throw missingConversation();
            const requests = completed.get(id) ?? new Map();
            const existing = requests.get(requestId);
            if (existing) return existing;
            if (previous.messages.length > 198) {
                throw Object.assign(new Error('Conversation is full.'), {
                    response: { status: 409, data: { error: { code: 'CONVERSATION_LIMIT_REACHED' } } },
                });
            }
            const user = {
                id: previewId(), role: 'user', content: request.message,
                createdAt: reply.message.createdAt, cards: [], pendingAction: null,
            };
            conversations.set(id, {
                ...previous, updatedAt: reply.message.createdAt, messages: [...previous.messages, user, reply.message],
            });
            const result = { conversationId: id, message: reply.message };
            if (requestId) requests.set(requestId, result);
            completed.set(id, requests);
            return result;
        },
    };
}
