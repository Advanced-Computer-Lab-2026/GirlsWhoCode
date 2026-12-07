import assert from 'node:assert/strict';
import test from 'node:test';
import { actionTypes } from '../src/features/mochi/actions/actionPreviewData.js';
import { actionFixtureForPrompt } from '../src/features/mochi/actions/actionPreviewFixtures.js';
import { chatResponseSchema, pendingActionSchema } from '../../server/src/features/mochi/contracts.js';

const conversationId = '507f1f77bcf86cd799439011';
const messageId = '507f1f77bcf86cd799439012';
const actionId = '507f1f77bcf86cd799439013';
const binding = { conversationId, messageId, actionId };
const prompts = {
    SUBMIT_SLOT_CHANGE_REQUEST: 'preview submit slot change',
    WITHDRAW_SLOT_CHANGE_REQUEST: 'preview withdraw slot change',
    CREATE_ACADEMIC_TERM: 'preview create academic term',
    CHANGE_COURSE_PUBLICATION: 'preview change course publication',
};

test('live proposals use the authenticated action contract and reopen read-only', async t => {
    let message;
    let saved;
    let result;
    let messageError;
    const actionPosts = [];
    const createdAt = new Date().toISOString();
    const conversation = () => ({ id: conversationId, createdAt, updatedAt: createdAt, messages: saved ? [saved] : [] });
    t.mock.module(new URL('../src/api/http.js', import.meta.url), {
        exports: { default: {
            async get(path) {
                return path.endsWith(conversationId)
                    ? { data: { data: { conversation: conversation() } } }
                    : { data: { data: { conversations: [] } }, headers: {} };
            },
            async post(path, body, options) {
                if (path === '/mochi/conversations') return { data: { data: { conversation: conversation() } } };
                if (path.endsWith('/messages')) {
                    if (messageError) throw messageError;
                    return { data: chatResponseSchema.parse({ data: { conversationId, message } }) };
                }
                actionPosts.push({ path, body, options });
                return result();
            },
        } },
    });
    const { createLiveSession } = await import('../src/features/mochi/liveSession.js');
    const { mutateMochiAction } = await import('../src/api/mochi.js');

    function prepare(type, overrides = {}) {
        messageError = null;
        const { action } = actionFixtureForPrompt(prompts[type], actionTypes[type].role, { id: actionId, now: Date.now() });
        message = {
            id: messageId, role: 'assistant', content: 'Review this proposed academic action.',
            createdAt, cards: [],
            pendingAction: { ...action, ...overrides },
        };
        saved = message;
    }

    async function scenario(role, run) {
        const { chat, actions } = createLiveSession(role);
        try {
            await run(chat, actions);
        } finally {
            actions.reset();
            chat.reset();
        }
    }

    for (const [type, { role }] of Object.entries(actionTypes)) {
        for (const operation of ['confirm', 'cancel']) {
            const index = actionPosts.length;
            prepare(type);
            const status = operation === 'confirm' ? 'SUCCEEDED' : 'CANCELLED';
            const response = Promise.withResolvers();
            result = () => response.promise;
            await scenario(role, async (chat, actions) => {
                chat.setDraft('Prepare an academic action');
                assert.equal(await chat.send('/profile'), true);
                assert.deepEqual(actions.getSnapshot().current, message.pendingAction);
                assert.equal(actionPosts.length, index);

                const settling = actions.operate(operation, binding);
                assert.equal(await actions.operate('confirm', binding), false);
                assert.equal(await actions.operate('cancel', binding), false);
                const { path, body, options } = actionPosts[index];
                assert.equal(path, '/mochi/actions/' + actionId + '/' + operation);
                assert.deepEqual(body, {});
                assert.ok(options.signal instanceof AbortSignal);

                const action = pendingActionSchema.parse({ ...message.pendingAction, status });
                saved = { ...message, pendingAction: action };
                response.resolve({ data: { data: { action } } });
                assert.equal(await settling, true);
                assert.equal(actions.getSnapshot().current.status, status);
                actions.leaveConversation();
                await chat.selectConversation(conversationId);
                assert.equal(chat.getSnapshot().messages[0].pendingAction.status, status);
                assert.equal(await actions.operate(operation, binding), false);
                assert.equal(actionPosts.length, index + 1);
            });
        }
    }
    await assert.rejects(mutateMochiAction('delete', conversationId, actionId));
    await assert.rejects(mutateMochiAction('confirm', conversationId, '../invalid'));
    assert.equal(actionPosts.length, 8);

    const type = 'CREATE_ACADEMIC_TERM';
    const admin = 'ADMINISTRATOR';
    for (const [code, status, expected] of [
        ['ACTION_EXPIRED', 410, 'EXPIRED'],
        ['ACTION_EXPIRED', 409, 'EXPIRED'],
        ['ACTION_CONFLICT', 409, 'conflict'],
        ['ACTION_CONFLICT', 503, 'unknown'],
        ['FORBIDDEN', 403, 'unavailable'],
        ['NOT_FOUND', 404, 'unavailable'],
    ]) {
        prepare(type);
        result = () => { throw { response: { status, data: { error: { code } } } }; };
        await scenario(admin, async (chat, actions) => {
            chat.setDraft('Prepare term creation');
            await chat.send('/profile');
            const before = actionPosts.length;
            assert.equal(await actions.operate('confirm', binding), false);
            const state = actions.getSnapshot();
            assert.equal(state.phase === 'idle' ? state.current.status : state.phase, expected);
            assert.equal(await actions.operate('cancel', binding), false);
            assert.equal(actionPosts.length, before + 1);
        });
    }

    const before = actionPosts.length;
    for (const variant of ['wrong role', 'settled history', 'different preview', 'expired', 'retry', 'history only']) {
        prepare(type, variant === 'expired' ? { expiresAt: new Date(0).toISOString() } : {});
        if (variant === 'settled history') saved = { ...message, pendingAction: { ...message.pendingAction, status: 'CANCELLED' } };
        if (variant === 'different preview') saved = { ...message, pendingAction: { ...message.pendingAction, details: [] } };
        if (variant === 'retry') messageError = new Error('Lost response');
        await scenario(variant === 'wrong role' ? 'ADVISING_STUDENT' : admin, async (chat, actions) => {
            if (variant === 'history only') {
                await chat.selectConversation(conversationId);
            } else {
                chat.setDraft('Prepare term creation');
                await chat.send('/profile');
                if (variant === 'retry') {
                    messageError = null;
                    assert.equal(await chat.send('/profile'), true);
                }
            }
            assert.equal(await actions.operate('confirm', binding), false, variant);
            assert.equal(actionPosts.length, before, variant);
        });
    }
});
