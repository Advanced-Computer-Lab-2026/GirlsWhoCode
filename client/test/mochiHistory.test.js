import assert from 'node:assert/strict';
import test from 'node:test';
import { createChatState } from '../src/features/mochi/chatState.js';
import { createPreviewHistoryTransport } from '../src/features/mochi/chatPreview.js';
import { messageSchema } from '../../server/src/features/mochi/contracts.js';

function conversation(id, content = id) {
    return { id, messages: [{ role: 'assistant', content }] };
}

test('loads history pages, deduplicates a moving row, and preserves the transcript', async () => {
    const cursors = [];
    const history = {
        async list({ cursor }) {
            cursors.push(cursor);
            return cursor
                ? { conversations: [{ id: 'a' }, { id: 'c' }], nextCursor: null }
                : { conversations: [{ id: 'a' }, { id: 'b' }], nextCursor: 'next' };
        },
        get: async id => conversation(id),
    };
    const chat = createChatState(undefined, history);
    await chat.selectConversation('b');
    await chat.loadHistory();
    await chat.loadHistory({ more: true });
    assert.deepEqual(cursors, [undefined, 'next']);
    assert.deepEqual(chat.getSnapshot().conversations.map(row => row.id), ['a', 'b', 'c']);
    assert.deepEqual(chat.getSnapshot().messages, conversation('b').messages);
    assert.equal(await chat.loadHistory({ more: true }), false);
});

test('late conversation and listing responses cannot replace a newer selection or signed-out state', async () => {
    const older = Promise.withResolvers();
    const listing = Promise.withResolvers();
    let oldSignal;
    let listSignal;
    const chat = createChatState(undefined, {
        get(id, { signal }) {
            if (id === 'old') {
                oldSignal = signal;
                return older.promise;
            }
            return Promise.resolve(conversation(id));
        },
        list({ signal }) { listSignal = signal; return listing.promise; },
    });
    const first = chat.selectConversation('old');
    await chat.selectConversation('new');
    assert.equal(oldSignal.aborted, true);
    older.resolve(conversation('old'));
    assert.equal(await first, false);
    assert.equal(chat.getSnapshot().conversationId, 'new');
    const pendingList = chat.loadHistory();
    chat.reset();
    assert.equal(listSignal.aborted, true);
    listing.resolve({ conversations: [{ id: 'old' }], nextCursor: null });
    assert.equal(await pendingList, false);
    assert.deepEqual(chat.getSnapshot().messages, []);
    assert.deepEqual(chat.getSnapshot().conversations, []);
});

test('inaccessible history is generic and previous content is cleared during selection', async () => {
    const chat = createChatState(undefined, {
        async get(id) {
            if (id === 'denied') throw new Error('internal academic details');
            return conversation(id);
        },
    });
    await chat.selectConversation('previous');
    assert.equal(await chat.selectConversation('denied'), false);
    assert.equal(chat.getSnapshot().conversationId, null);
    assert.deepEqual(chat.getSnapshot().messages, []);
    assert.match(chat.getSnapshot().conversationError, /couldn’t be opened/);
    assert.doesNotMatch(chat.getSnapshot().conversationError, /academic details/);
});

test('limit feedback blocks further sends and starting a new conversation carries the unsent draft', async () => {
    let sent = 0;
    const chat = createChatState(async () => {
        sent += 1;
        throw Object.assign(new Error(), { response: { status: 409, data: { error: { code: 'CONVERSATION_LIMIT_REACHED' } } } });
    }, {
        get: async id => conversation(id),
        create: async () => ({ id: 'fresh', messages: [] }),
        list: async () => ({ conversations: [], nextCursor: null }),
    });
    await chat.selectConversation('full');
    chat.setDraft('Keep this draft');
    await chat.send('/profile');
    assert.equal(chat.getSnapshot().full, true);
    assert.match(chat.getSnapshot().error, /Start a new conversation/);
    assert.equal(await chat.send('/profile'), false);
    assert.equal(sent, 1);
    await chat.selectConversation();
    assert.equal(chat.getSnapshot().full, false);
    assert.equal(chat.getSnapshot().draft, 'Keep this draft');
    assert.equal(chat.getSnapshot().conversationId, 'fresh');
});

test('failed sends reconcile saved messages and reuse the same request ID for an identical retry', async () => {
    const ids = [];
    const chat = createChatState(async (id, _body, { requestId }) => {
        ids.push(requestId);
        if (ids.length === 1) throw new Error('connection closed');
        return { conversationId: id, message: { role: 'assistant', content: 'Done' } };
    }, {
        create: async () => conversation('created'),
        get: async id => conversation(id, 'Saved before the error'),
        list: async () => ({ conversations: [], nextCursor: null }),
    });
    chat.setDraft('Preserved request');
    assert.equal(await chat.send('/profile'), false);
    assert.equal(chat.getSnapshot().messages[0].content, 'Saved before the error');
    assert.equal(await chat.send('/profile'), true);
    assert.ok(ids[0]);
    assert.equal(ids[0], ids[1]);
});

test('development fixtures have two bounded pages and replay only synthetic shared message DTOs', async () => {
    const api = createPreviewHistoryTransport();
    const first = await api.list();
    const next = await api.list({ cursor: first.nextCursor });
    assert.equal(first.conversations.length, 20);
    assert.equal(next.conversations.length, 1);
    assert.equal(next.nextCursor, null);
    const reopened = await api.get(first.conversations[0].id);
    assert.equal(messageSchema.safeParse(reopened.messages[0]).success, true);
    assert.match(reopened.messages[0].content, /synthetic/);
    const created = await api.create();
    assert.deepEqual((await api.get(created.id)).messages, []);
    await assert.rejects(api.send(created.id, { message: 'Hello' }), /only in development/);
});
