import assert from 'node:assert/strict';
import test from 'node:test';
import { buildPreviewResponse, createPreviewHistoryTransport } from '../src/features/mochi/chatPreview.js';
import { createChatState } from '../src/features/mochi/chatState.js';
import { createActionState } from '../src/features/mochi/actions/actionState.js';
import { actionFixtureForPrompt } from '../src/features/mochi/actions/actionPreviewFixtures.js';
import { createActionPreviewTransport } from '../src/features/mochi/actions/actionPreviewTransport.js';

const role = 'ADVISING_STUDENT';
const date = Date.parse('2026-12-07T10:00:00Z');
const conversationId = '507f1f77bcf86cd799439011';
const messageId = '507f1f77bcf86cd799439012';
const actionId = '507f1f77bcf86cd799439013';
const context = { conversationId, messageId, actionId };
const fixture = scenario => actionFixtureForPrompt(`preview submit slot change / ${scenario}`, role, { id: actionId, now: date });
const refresh = (status, override = {}) => ({ conversationId, action: { ...fixture('success').action, status }, ...override });
const reply = {
    conversationId, message: { id: messageId, role: 'assistant', pendingAction: fixture('success').action },
};

function setup(mutate) {
    let scope = { conversationId, pending: null, conversationLoading: false };
    let clock = date;
    let expire;
    const controller = createActionState({
        role, mutate, chatScope: () => scope, now: () => clock,
        setTimer: callback => { expire = callback; return 1; },
        clearTimer: () => { expire = undefined; },
    });
    return {
        controller,
        setScope: next => { scope = next; },
        advance: ms => { clock += ms; },
        triggerExpiry: () => expire?.(),
        hasTimer: () => Boolean(expire),
    };
}

test('locks Confirm and Cancel synchronously and displays only bound progress and verified success', async () => {
    const result = Promise.withResolvers();
    let reportProgress;
    let calls = 0;
    const { controller, hasTimer } = setup((operation, id, action, { onProgress }) => {
        calls += 1;
        assert.deepEqual([operation, id, action], ['confirm', conversationId, actionId]);
        reportProgress = onProgress;
        return result.promise;
    });
    controller.receiveFreshReply(reply);
    const running = controller.operate('confirm', context);
    assert.equal(controller.getSnapshot().phase, 'confirming');
    assert.equal(controller.getSnapshot().busy, true);
    assert.equal(await controller.operate('confirm', context), false);
    assert.equal(await controller.operate('cancel', context), false);
    assert.equal(calls, 1);
    reportProgress(refresh('SUCCEEDED'));
    reportProgress(refresh('EXECUTING', { conversationId: messageId }));
    assert.equal(controller.getSnapshot().current.status, 'PENDING');
    reportProgress(refresh('REVALIDATING'));
    assert.equal(controller.getSnapshot().current.status, 'REVALIDATING');
    reportProgress(refresh('EXECUTING'));
    reportProgress(refresh('REVALIDATING'));
    assert.equal(controller.getSnapshot().current.status, 'EXECUTING');
    result.resolve(refresh('SUCCEEDED'));
    assert.equal(await running, true);
    assert.equal(controller.getSnapshot().current.status, 'SUCCEEDED');
    assert.equal(controller.getSnapshot().busy, false);
    assert.equal(hasTimer(), false);
    controller.receiveFreshReply(reply);
    assert.equal(await controller.operate('confirm', context), false);
});

test('rejects history-only proposals, mismatched action bindings, wrong roles, and concurrent chat sends', async () => {
    const { controller, setScope } = setup(() => assert.fail('Unexpected mutation'));
    assert.equal(await controller.operate('confirm', context), false);
    controller.receiveFreshReply({ ...reply, message: {
        ...reply.message, pendingAction: { ...reply.message.pendingAction, type: 'CREATE_ACADEMIC_TERM' },
    } });
    assert.equal(controller.getSnapshot().proposal, null);
    controller.receiveFreshReply(reply);
    assert.equal(await controller.operate('confirm', { ...context, messageId: actionId }), false);
    assert.equal(await controller.operate('confirm', { ...context, actionId: messageId }), false);
    setScope({ conversationId, pending: {} });
    assert.equal(await controller.operate('confirm', context), false);
    setScope({ conversationId: messageId });
    assert.equal(await controller.operate('cancel', context), false);
    controller.leaveConversation();
    setScope({ conversationId });
    assert.equal(await controller.operate('confirm', context), false);
    controller.receiveFreshReply(reply);
    assert.equal(controller.getSnapshot().proposal, null);
});

test('expiry timer disables an idle proposal and expiry is checked again at dispatch', async () => {
    const { controller, advance, triggerExpiry, hasTimer } = setup(() => assert.fail('Expired mutation'));
    controller.receiveFreshReply(reply);
    advance(600_000);
    assert.equal(controller.getSnapshot().pastExpiry, false);
    assert.equal(await controller.operate('confirm', context), false);
    assert.equal(controller.getSnapshot().pastExpiry, true);
    assert.equal(hasTimer(), false);

    controller.reset();
    controller.receiveFreshReply({ ...reply, message: {
        ...reply.message, pendingAction: { ...reply.message.pendingAction, expiresAt: new Date(date + 601_000).toISOString() },
    } });
    advance(1000);
    triggerExpiry();
    assert.equal(controller.getSnapshot().pastExpiry, true);
});

test('malformed, stale, or mismatched outcomes never produce success or enable a retry', async () => {
    const verified = refresh('SUCCEEDED');
    for (const outcome of [
        undefined, { conversationId, message: { content: 'Action succeeded' } },
        refresh('SUCCEEDED', { conversationId: messageId }),
        refresh('SUCCEEDED', { action: { ...verified.action, id: messageId } }),
        refresh('SUCCEEDED', { action: { ...verified.action, type: 'WITHDRAW_SLOT_CHANGE_REQUEST' } }),
        refresh('SUCCEEDED', { action: { ...verified.action, summary: 'Different academic action' } }),
        refresh('CANCELLED'), refresh('PENDING'),
    ]) {
        let calls = 0;
        const { controller } = setup(async () => { calls += 1; return outcome; });
        controller.receiveFreshReply(reply);
        assert.equal(await controller.operate('confirm', context), false);
        assert.equal(controller.getSnapshot().current.status, 'PENDING');
        assert.equal(controller.getSnapshot().phase, 'unknown');
        assert.equal(await controller.operate('confirm', context), false);
        assert.equal(calls, 1);
    }
});

test('aborts, timeouts, and conflicts do not assert success or failure or automatically retry', async () => {
    for (const error of [new DOMException('Aborted', 'AbortError'), new DOMException('Timeout', 'TimeoutError'),
        new Error('Transport unavailable'), Object.assign(new Error('Conflict'), { code: 'ACTION_CONFLICT' })]) {
        let calls = 0;
        const { controller } = setup(async () => { calls += 1; throw error; });
        controller.receiveFreshReply(reply);
        assert.equal(await controller.operate('confirm', context), false);
        assert.equal(controller.getSnapshot().phase, error.code === 'ACTION_CONFLICT' ? 'conflict' : 'unknown');
        assert.equal(controller.getSnapshot().current.status, 'PENDING');
        assert.equal(await controller.operate('cancel', context), false);
        assert.equal(calls, 1);
    }
});

test('switching conversations or resetting a session discards late results and clears timers', async () => {
    for (const method of ['leaveConversation', 'reset']) {
        const result = Promise.withResolvers();
        let signal;
        const { controller, hasTimer } = setup((_operation, _id, _action, options) => {
            signal = options.signal;
            return result.promise;
        });
        controller.receiveFreshReply(reply);
        const running = controller.operate('confirm', context);
        assert.equal(hasTimer(), true);
        controller[method]();
        assert.equal(hasTimer(), false);
        assert.equal(signal.aborted, true);
        result.resolve(refresh('SUCCEEDED'));
        assert.equal(await running, false);
        assert.equal(controller.getSnapshot().proposal, null);
        assert.equal(controller.getSnapshot().current, null);
    }
});

test('fixture transport simulates authoritative success, failure, expiry, conflict, uncertainty, and cancellation', async () => {
    for (const [scenario, operation, expected] of [
        ['success', 'confirm', 'SUCCEEDED'], ['success', 'cancel', 'CANCELLED'],
        ['fail', 'confirm', 'FAILED'], ['expires', 'confirm', 'EXPIRED'],
        ['conflict', 'confirm', 'CANCELLED'], ['uncertain', 'confirm', 'SUCCEEDED'],
    ]) {
        const progress = [];
        const transport = createActionPreviewTransport({
            now: () => date + (scenario === 'expires' ? 8000 : 0),
            wait: async () => {},
        });
        transport.add(conversationId, fixture(scenario));
        assert.equal(transport.get(messageId, actionId), null);
        const result = transport.mutate(operation, conversationId, actionId, {
            onProgress: ({ action }) => progress.push(action.status),
        });
        if (scenario === 'conflict' || scenario === 'uncertain') {
            await assert.rejects(result, { code: scenario === 'conflict' ? 'ACTION_CONFLICT' : 'OUTCOME_UNKNOWN' });
        } else {
            assert.equal((await result).action.status, expected);
        }
        assert.equal(transport.get(conversationId, actionId).status, expected);
        if (['SUCCEEDED', 'FAILED'].includes(expected)) assert.deepEqual(progress, ['REVALIDATING', 'EXECUTING']);
    }
});

test('only a fresh chat reply enables operations, and synthetic history retains settled outcomes read-only', async () => {
    const respond = async (_id, request) => buildPreviewResponse(request.message).data;
    const api = createPreviewHistoryTransport({ role, respond, now: () => date, wait: async () => {} });
    const controller = createActionState({
        role, mutate: api.mutateAction, chatScope: () => chat.getSnapshot(),
        now: () => date, setTimer: () => 1, clearTimer: () => {},
    });
    const chat = createChatState(api.send, api, { onAssistantReply: controller.receiveFreshReply });
    chat.setDraft('preview submit slot change');
    assert.equal(await chat.send('/profile'), true);
    const pending = controller.getSnapshot().proposal;
    const input = { conversationId: pending.conversationId, messageId: pending.messageId, actionId: pending.action.id };
    assert.equal(await controller.operate('cancel', input), true);
    assert.equal(controller.getSnapshot().current.status, 'CANCELLED');
    controller.leaveConversation();
    await chat.selectConversation(pending.conversationId);
    assert.equal(chat.getSnapshot().messages.at(-1).pendingAction.status, 'CANCELLED');
    assert.equal(controller.getSnapshot().proposal, null);
    assert.equal(await controller.operate('confirm', input), false);
    controller.reset();
    chat.reset();
    const otherAccount = createPreviewHistoryTransport({ role: 'NORMAL_STUDENT', respond });
    await assert.rejects(otherAccount.get(pending.conversationId), /Conversation not found/);
    const otherConversation = await otherAccount.create();
    const response = await otherAccount.send(otherConversation.id, { message: 'preview create academic term' });
    assert.equal(response.message.pendingAction, null);
});
