import assert from 'node:assert/strict';
import test from 'node:test';
import { canSubmitChat, createChatState } from '../src/features/mochi/chatState.js';

const id = '507f1f77bcf86cd799439011';
const user = { id: 'u', role: 'user', content: 'Hello' };
const assistant = { id: 'a', role: 'assistant', content: 'Hi there' };
const conversation = messages => ({ id, messages });
const reply = { conversationId: id, message: assistant };

function httpError(code, status = 409) {
    return Object.assign(new Error('Private error'), { response: { status, data: { error: { code } } } });
}

function setup({ respond, get = async () => conversation([]) }) {
    const calls = [];
    const history = {
        create: async () => conversation([]),
        get,
        list: async () => ({ conversations: [{ id }], nextCursor: null }),
    };
    const chat = createChatState((conversationId, body, { requestId }) => {
        calls.push({ conversationId, body, requestId });
        return respond(calls.length);
    }, history);
    chat.setDraft('  Hello  ');
    return { chat, calls, history };
}

test('sends the original envelope as JSON through the shared client', async t => {
    const post = t.mock.fn(async path => ({ data: { data: path.endsWith('/messages') ? reply : { conversation: conversation([]) } } }));
    const get = t.mock.fn(async (path, { params }) => path.endsWith(id)
        ? { data: { data: { conversation: conversation([user, assistant]) } } }
        : { data: { data: { conversations: [{ id }] } }, headers: { link: params.cursor ? '' : '<?cursor=next>; rel="next"' } });
    t.mock.module(new URL('../src/api/http.js', import.meta.url), {
        exports: { default: { get, post } },
    });
    const { createMochiConversation, getMochiConversation, listMochiConversations, sendMochiMessage } = await import('../src/api/mochi.js');
    const signal = new AbortController().signal;
    const body = { message: 'Hello', pageContext: { pathname: '/profile' } };
    assert.deepEqual(await sendMochiMessage(id, body, { signal, requestId: 'original-id' }), reply);
    assert.deepEqual(post.mock.calls[0].arguments, [
        '/mochi/conversations/' + id + '/messages', { ...body, requestId: 'original-id' }, { signal, timeout: 120_000 },
    ]);
    assert.deepEqual(await createMochiConversation({ signal }), conversation([]));
    assert.deepEqual(post.mock.calls[1].arguments, ['/mochi/conversations', {}, { signal }]);
    assert.deepEqual(await listMochiConversations({ signal }), { conversations: [{ id }], nextCursor: 'next' });
    assert.deepEqual(await listMochiConversations({ cursor: 'next', signal }), { conversations: [{ id }], nextCursor: null });
    assert.deepEqual(get.mock.calls[1].arguments, ['/mochi/conversations', { params: { cursor: 'next' }, signal }]);
    assert.deepEqual(await getMochiConversation(id, { signal }), conversation([user, assistant]));
});

test('Retry is enabled after an uncertain send, including with a retained pending message', async () => {
    const reconciliation = Promise.withResolvers();
    const readingHistory = Promise.withResolvers();
    const { chat, calls } = setup({
        respond: async () => { throw new Error('Connection closed'); },
        get: () => {
            readingHistory.resolve();
            return reconciliation.promise;
        },
    });
    const first = chat.send('/profile');
    await readingHistory.promise;
    const reconciling = chat.getSnapshot();
    assert.equal(reconciling.retryPending, true);
    assert.equal(reconciling.draft, '');
    assert.equal(reconciling.sending, true);
    assert.equal(canSubmitChat(reconciling), false);

    reconciliation.resolve(conversation([]));
    assert.equal(await first, false);
    const ready = chat.getSnapshot();
    assert.equal(ready.draft, '');
    assert.equal(canSubmitChat(ready), true);
    assert.equal(canSubmitChat({ ...ready, pending: reconciling.pending }), true);

    chat.setDraft('Changed draft');
    assert.equal(chat.getSnapshot().draft, ready.draft);
    const retry = chat.send('/schedule');
    assert.equal(canSubmitChat(chat.getSnapshot()), false);
    assert.equal(await chat.send('/schedule'), false);
    await retry;
    assert.equal(calls.length, 2);
    assert.deepEqual(calls[0], calls[1]);
});

test('a lost POST response reconciles a saved turn and retries only the frozen envelope', async () => {
    const { chat, calls } = setup({
        respond: async attempt => {
            if (attempt === 1) throw new Error('Connection closed');
            return reply;
        },
        get: async () => conversation([user, assistant]),
    });
    assert.equal(await chat.send('/profile'), false);
    assert.deepEqual(chat.getSnapshot().messages, [user, assistant]);
    assert.equal(chat.getSnapshot().retryPending, true);
    assert.equal(calls.length, 1);
    await chat.selectConversation(id);
    assert.equal(chat.getSnapshot().draft, '');
    assert.equal(await chat.send('/schedule'), true);
    assert.deepEqual(calls[0], calls[1]);
    assert.match(calls[0].requestId, /^[0-9a-f-]{36}$/);
    assert.deepEqual(calls[0].body, { message: 'Hello', pageContext: { pathname: '/profile' } });
    assert.deepEqual(chat.getSnapshot().messages, [user, assistant]);
});

test('in-progress responses keep the original ID and show exactly one saved user message', async () => {
    const { chat, calls } = setup({
        respond: async () => { throw httpError('REQUEST_IN_PROGRESS'); },
        get: async () => conversation([user]),
    });
    assert.equal(await chat.send('/profile'), false);
    assert.match(chat.getSnapshot().error, /outcome is uncertain/);
    assert.match(chat.getSnapshot().error, /Your message is saved/);
    assert.deepEqual(chat.getSnapshot().messages, [user]);
    assert.equal(chat.getSnapshot().pending, null);
    assert.equal(canSubmitChat(chat.getSnapshot()), true);
    assert.equal(canSubmitChat({ ...chat.getSnapshot(), pending: { ...user, saved: true } }), true);
    chat.setDraft('Unintentional edit');
    const retry = chat.send('/elsewhere');
    assert.equal(chat.getSnapshot().pending.saved, true);
    assert.equal(canSubmitChat(chat.getSnapshot()), false);
    assert.equal(await chat.send('/elsewhere'), false);
    await retry;
    assert.deepEqual(calls[0], calls[1]);
    assert.deepEqual(chat.getSnapshot().messages, [user]);
});

for (const [code, feedback] of [
    ['REQUEST_FAILED', /start a new request/],
    ['REQUEST_CONFLICT', /conflicts with a previous submission/],
]) {
    test(code + ' reconciles the partial turn and permits a deliberate new submission', async () => {
        const { chat, calls } = setup({
            respond: async attempt => {
                if (attempt === 1) throw httpError(code);
                return reply;
            },
            get: async () => conversation([user]),
        });
        assert.equal(await chat.send('/profile'), false);
        assert.match(chat.getSnapshot().error, feedback);
        assert.deepEqual(chat.getSnapshot().messages, [user]);
        assert.equal(chat.getSnapshot().retryPending, false);
        assert.equal(chat.getSnapshot().draft, '');
        assert.equal(chat.getSnapshot().failedDraft, 'Hello');
        assert.equal(calls.length, 1);
        await chat.send('/schedule');
        assert.notEqual(calls[0].requestId, calls[1].requestId);
        assert.equal(calls[1].body.pageContext.pathname, '/schedule');
    });
}

test('an acknowledged POST stays visible when history needs a separate refresh', async () => {
    let reads = 0;
    const { chat, calls } = setup({
        respond: async () => reply,
        get: async () => {
            if (++reads === 1) throw new Error('GET offline');
            return conversation([user, assistant]);
        },
    });
    assert.equal(await chat.send('/profile'), true);
    assert.equal(chat.getSnapshot().draft, '');
    assert.equal(chat.getSnapshot().error, '');
    assert.match(chat.getSnapshot().refreshError, /Mochi replied/);
    assert.deepEqual(chat.getSnapshot().messages.map(message => message.content), ['Hello', 'Hi there']);
    assert.equal(await chat.refreshConversation(), true);
    assert.deepEqual(chat.getSnapshot().messages, [user, assistant]);
    assert.equal(chat.getSnapshot().refreshError, '');
    assert.equal(calls.length, 1);
});

test('a new session can reopen a persisted conversation without resending a turn', async () => {
    const { chat, calls, history } = setup({
        respond: async () => reply,
        get: async () => conversation([user, assistant]),
    });
    await chat.send('/profile');
    chat.reset();
    const refreshed = createChatState(undefined, history);
    await refreshed.loadHistory();
    assert.deepEqual(refreshed.getSnapshot().conversations, [{ id }]);
    assert.equal(await refreshed.selectConversation(id), true);
    assert.deepEqual(refreshed.getSnapshot().messages, [user, assistant]);
    assert.equal(calls.length, 1);
});

test('switching conversations aborts the old send and ignores its late reply', async () => {
    const pending = Promise.withResolvers();
    const otherId = '507f1f77bcf86cd799412';
    let signal;
    const chat = createChatState((_id, _body, options) => {
        signal = options.signal;
        return pending.promise;
    }, {
        get: async selected => ({ id: selected, messages: selected === id ? [] : [assistant] }),
    });
    await chat.selectConversation(id);
    chat.setDraft('Hello');
    const send = chat.send('/profile');
    await chat.selectConversation(otherId);
    assert.equal(signal.aborted, true);
    pending.resolve(reply);
    assert.equal(await send, false);
    assert.equal(chat.getSnapshot().conversationId, otherId);
    assert.deepEqual(chat.getSnapshot().messages, [assistant]);
});

for (const status of [401, 403]) {
    test('authorization loss clears history and ignores a concurrent stale reply (' + status + ')', async () => {
        const pending = Promise.withResolvers();
        const chat = createChatState(() => pending.promise, {
            get: async () => conversation([user, assistant]),
            list: async () => { throw httpError('ACCESS_DENIED', status); },
        });
        await chat.selectConversation(id);
        chat.setDraft('Hello');
        const send = chat.send('/profile');
        await chat.loadHistory();
        pending.resolve(reply);
        assert.equal(await send, false);
        assert.equal(chat.getSnapshot().accessDenied, true);
        assert.deepEqual(chat.getSnapshot().messages, []);
        assert.equal(chat.getSnapshot().draft, '');
        assert.match(chat.getSnapshot().error, status === 401 ? /session has ended/ : /access to mochi was denied/i);
    });
}


test('confirmed terminal rate limit permits a new ID and displays provider delay', async () => {
    const failure = httpError('RATE_LIMITED', 429);
    Object.assign(failure.response.data.error, { requestState: 'FAILED', retryAfterSeconds: 12 });
    const { chat, calls } = setup({ respond: async attempt => { if (attempt === 1) throw failure; return reply; }, get: async () => conversation([user]) });
    assert.equal(await chat.send('/profile'), false);
    assert.match(chat.getSnapshot().error, /12 seconds/);
    assert.equal(chat.getSnapshot().retryPending, false);
    assert.equal(canSubmitChat(chat.getSnapshot()), true);
    await chat.send('/profile');
    assert.notEqual(calls[0].requestId, calls[1].requestId);
});

test('uncertain rate limit retains the original request ID', async () => {
    const { chat, calls } = setup({ respond: async () => { throw httpError('RATE_LIMITED', 429); } });
    await chat.send('/profile');
    assert.equal(chat.getSnapshot().retryPending, true);
    await chat.send('/profile');
    assert.equal(calls[0].requestId, calls[1].requestId);
});

test('a terminal cooldown leaves the composer empty and a new draft replaces the failed submission', async () => {
    const failure = httpError('RATE_LIMITED', 429);
    Object.assign(failure.response.data.error, { requestState: 'FAILED', retryAfterSeconds: 1192 });
    const { chat, calls } = setup({ respond: async attempt => { if (attempt === 1) throw failure; return reply; }, get: async () => conversation([user]) });
    assert.equal(await chat.send('/profile'), false);
    assert.equal(chat.getSnapshot().draft, '');
    assert.match(chat.getSnapshot().error, /19 min 52 sec/);
    chat.setDraft('New question');
    assert.equal(chat.getSnapshot().failedDraft, '');
    assert.equal(await chat.send('/profile'), true);
    assert.equal(calls[1].body.message, 'New question');
    assert.notEqual(calls[0].requestId, calls[1].requestId);
});
