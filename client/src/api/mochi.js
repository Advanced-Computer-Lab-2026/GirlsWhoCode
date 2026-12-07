import http from './http.js';

// Call only after the production router and message persistence are ready.
export async function createMochiConversation({ signal } = {}) {
    const response = await http.post('/mochi/conversations', {}, { signal });
    return response.data.data.conversation;
}

function conversationPath(conversationId) {
    if (typeof conversationId !== 'string' || !/^[a-f\d]{24}$/i.test(conversationId)) {
        throw new Error('Invalid Mochi conversation ID.');
    }
    return `/mochi/conversations/${conversationId}`;
}

export async function listMochiConversations({ cursor, signal } = {}) {
    const response = await http.get('/mochi/conversations', { params: { cursor }, signal });
    const nextCursor = response.headers.link?.match(/<\?cursor=([A-Za-z0-9_-]{1,160})>;\s*rel="next"/)?.[1] ?? null;
    return { conversations: response.data.data.conversations, nextCursor };
}

export async function getMochiConversation(conversationId, { signal } = {}) {
    const response = await http.get(conversationPath(conversationId), { signal });
    return response.data.data.conversation;
}

export async function sendMochiMessage(conversationId, request, { signal, requestId } = {}) {
    const response = await http.post(`${conversationPath(conversationId)}/messages`, { ...request, requestId: requestId ?? request.requestId }, { signal, timeout: 120_000 });
    return response.data.data;
}

export async function mutateMochiAction(operation, conversationId, actionId, { signal } = {}) {
    if ((operation !== 'confirm' && operation !== 'cancel')
        || typeof actionId !== 'string' || !/^[a-f\d]{24}$/i.test(actionId)) {
        throw new Error('Invalid Mochi action request.');
    }
    const response = await http.post('/mochi/actions/' + actionId + '/' + operation, {}, { signal, timeout: 30_000 });
    return { conversationId, action: response.data?.data?.action };
}
