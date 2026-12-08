import assert from 'node:assert/strict';
import test from 'node:test';
import { chatResponseSchema, MOCHI_LIMITS, sendMessageSchema } from '../../server/src/features/mochi/contracts.js';
import { buildChatRequest, createChatState, MAX_MESSAGE_LENGTH } from '../src/features/mochi/chatState.js';
import { buildPreviewResponse, sendPreviewMessage } from '../src/features/mochi/chatPreview.js';

test('validates text boundaries and includes only contract-compliant pathname context', () => {
    assert.equal(MAX_MESSAGE_LENGTH, MOCHI_LIMITS.MAX_MESSAGE_LENGTH);
    assert.equal(buildChatRequest('  ', '/student/schedule'), null);
    assert.equal(buildChatRequest('a'.repeat(MAX_MESSAGE_LENGTH + 1)), null);
    const request = buildChatRequest('a'.repeat(MAX_MESSAGE_LENGTH), '/student/schedule');
    assert.deepEqual(sendMessageSchema.parse(request), request);
    assert.deepEqual(buildChatRequest(' Hello ', '/student/schedule'), {
        message: 'Hello', pageContext: { pathname: '/student/schedule' },
    });
    assert.deepEqual(buildChatRequest('Hello', '/' + 'a'.repeat(500)), { message: 'Hello' });
});

test('preview fixture matches the shared schema and preview transport rejects outside Vite development', async () => {
    const fixture = chatResponseSchema.parse(buildPreviewResponse());
    assert.equal(fixture.data.message.role, 'assistant');
    assert.match(fixture.data.message.content, /preview reply/);
    assert.deepEqual(fixture.data.message.cards, []);
    assert.equal(fixture.data.message.pendingAction, null);
    await assert.rejects(sendPreviewMessage(), /only in development/);
});

test('tracks pending state and blocks simultaneous sends before a render can disable the button', async () => {
    const calls = [];
    const { promise, resolve } = Promise.withResolvers();
    const chat = createChatState((id, request) => {
        calls.push({ id, request });
        return promise;
    });
    chat.setDraft('Hello');
    const first = chat.send('/student/schedule');
    assert.equal(chat.getSnapshot().pending.content, 'Hello');
    assert.equal(await chat.send('/student/schedule'), false);
    chat.setDraft('Duplicate');
    assert.equal(chat.getSnapshot().draft, '');
    assert.deepEqual(calls, [{
        id: undefined, request: { message: 'Hello', pageContext: { pathname: '/student/schedule' } },
    }]);

    const reply = buildPreviewResponse().data;
    resolve(reply);
    assert.equal(await first, true);
    assert.deepEqual(chat.getSnapshot().messages, [
        { role: 'user', content: 'Hello' },
        { role: 'assistant', content: reply.message.content },
    ]);
    assert.equal(chat.getSnapshot().draft, '');
    assert.equal(chat.getSnapshot().pending, null);
    chat.setDraft('Follow up');
    assert.equal(await chat.send('/profile'), true);
    assert.deepEqual(calls[1], {
        id: reply.conversationId, request: { message: 'Follow up', pageContext: { pathname: '/profile' } },
    });
});

test('retains retry request separately after a failed response, keeps raw errors private and recovers on retry', async () => {
    let attempts = 0;
    const chat = createChatState(async () => {
        if (++attempts === 1) throw new Error('<script>private error</script>');
        return buildPreviewResponse().data;
    });
    chat.setDraft('Try this');
    assert.equal(await chat.send('/profile'), false);
    assert.equal(chat.getSnapshot().draft, '');
    assert.equal(chat.getSnapshot().failedDraft, 'Try this');
    assert.match(chat.getSnapshot().error, /please try again/i);
    assert.doesNotMatch(chat.getSnapshot().error, /private error/);
    assert.deepEqual(chat.getSnapshot().messages, []);
    assert.equal(await chat.send('/profile'), true);
    assert.equal(chat.getSnapshot().error, '');
    assert.equal(chat.getSnapshot().messages.length, 2);
});

test('session reset clears transcript, draft and conversation ID and discards a late response', async () => {
    const { promise, resolve } = Promise.withResolvers();
    const calls = [];
    const chat = createChatState((id, _request, { signal }) => {
        calls.push({ id, signal });
        return calls.length === 2 ? promise : Promise.resolve(buildPreviewResponse().data);
    });
    chat.setDraft('First account');
    await chat.send('/profile');
    chat.setDraft('Pending account data');
    const pending = chat.send('/profile');
    assert.ok(calls[1].id);
    chat.reset();
    assert.equal(calls[1].signal.aborted, true);
    assert.deepEqual(chat.getSnapshot(), { draft: '', messages: [], pending: null, sending: false, error: '', failedDraft: '' });
    chat.setDraft('Next session');
    await chat.send('/profile');
    assert.equal(calls[2].id, undefined);
    resolve(buildPreviewResponse().data);
    assert.equal(await pending, false);
    assert.equal(chat.getSnapshot().messages[0].content, 'Next session');
    assert.equal(chat.getSnapshot().messages.length, 2);
});
