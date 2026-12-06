import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { transformSync } from 'rolldown/utils';
import { chatResponseSchema } from '../../server/src/features/mochi/contracts.js';
import { buildPreviewResponse, createPreviewHistoryTransport } from '../src/features/mochi/chatPreview.js';
import { createChatState } from '../src/features/mochi/chatState.js';
import { readPreviewCards } from '../src/features/mochi/cards/cardData.js';
import { previewPrompts } from '../src/features/mochi/cards/previewFixtures.js';

// Compile only the imported JSX for static rendering, using the frontend build's transformer.
const hooks = registerHooks({
    load(url, context, nextLoad) {
        if (!url.endsWith('.jsx')) return nextLoad(url, context);
        const file = new URL(url);
        const source = transformSync(file.pathname, readFileSync(file, 'utf8'), {
            jsx: { runtime: 'automatic' },
        }).code;
        return { format: 'module', source, shortCircuit: true };
    },
});
let MochiMessageCards;
try {
    ({ default: MochiMessageCards } = await import('../src/features/mochi/cards/MochiMessageCards.jsx'));
} finally {
    hooks.deregister();
}

function markup(cards, role = 'NORMAL_STUDENT', sender = 'assistant') {
    return renderToStaticMarkup(createElement(MochiMessageCards, { role, message: { role: sender, cards } }));
}

test('each sample prompt produces the expected shared card and an accessible expandable preview', () => {
    const cases = [
        ['schedule', 'Paper Lantern Design', 'Monday'],
        ['course', 'DEMO 101', '3 credits'],
        ['request', 'Switch illustration workshop group', 'Pending'],
        ['statistics', 'Missed sessions', '<dd>0</dd>'],
    ];
    for (const [index, [type, detail, secondary]] of cases.entries()) {
        const response = chatResponseSchema.parse(buildPreviewResponse(previewPrompts[index]));
        const { cards } = response.data.message;
        assert.deepEqual(cards.map(card => card.type), [type]);
        const html = markup(cards);
        assert.ok(html.includes(detail) && html.includes(secondary));
        assert.match(html, /<details open=""><summary><h3>/);
        assert.match(html, /Fictional preview/);
    }
    assert.deepEqual(buildPreviewResponse('Hello').data.message.cards, []);
});

test('all card types render explicit empty states and do not treat zero as missing', () => {
    const cards = [
        { type: 'schedule', title: 'Schedule', data: { sessions: [] } },
        { type: 'course', title: 'Courses', data: { courses: [] } },
        { type: 'request', title: 'Requests', data: { requests: [] } },
        { type: 'statistics', title: 'Statistics', data: { metrics: [] } },
    ];
    const html = markup(cards);
    for (const phrase of ['No sessions', 'No registered courses', 'No requests', 'No statistics available']) {
        assert.ok(html.includes(phrase));
    }
    assert.match(markup([{ ...cards[3], data: { metrics: [{ label: 'Total', value: 0 }] } }]), /<dd>0<\/dd>/);
});

test('skips invalid cards and their text without affecting valid neighboring cards', () => {
    const valid = buildPreviewResponse(previewPrompts[0]).data.message.cards[0];
    const privateTitle = 'DO_NOT_SHOW_PRIVATE_LABEL';
    const invalid = [
        null,
        { type: 'other', title: privateTitle, data: {} },
        { type: 'schedule', title: privateTitle },
        { type: 'schedule', title: privateTitle, data: { sessions: [{ day: 'Tuesday', start: '98:00' }] } },
        { type: 'schedule', title: privateTitle, data: { sessions: Array(13).fill(valid.data.sessions[0]) } },
        { type: 'statistics', title: privateTitle, data: { metrics: [{ label: 'NaN', value: Infinity }] } },
        { type: 'request', title: privateTitle, data: { requests: [], sensitive: 'internal' } },
        { type: 'course', title: privateTitle, data: { courses: [{ code: 'X', name: 'X', credits: '3' }] } },
        { ...valid, title: privateTitle, navigation: { target: 'https://example.invalid' } },
    ];
    const html = markup([...invalid, valid]);
    assert.doesNotMatch(html, /DO_NOT_SHOW_PRIVATE_LABEL|internal|example\.invalid/);
    assert.match(html, /Example weekly schedule/);
    assert.equal(markup(invalid), '');
    assert.equal(markup(undefined), '');
    assert.equal(markup([valid], 'NORMAL_STUDENT', 'user'), '');
    assert.equal(readPreviewCards(Array(21).fill(valid), 'NORMAL_STUDENT').length, 0);
});

test('renders unsafe-looking strings as text and never creates an active preview link', () => {
    const html = markup([{
        type: 'course', title: '<script>bad()</script>',
        data: { courses: [{ code: 'DEMO', name: '<img src=x onerror=bad()>', credits: 0 }] },
        navigation: { target: 'MY_COURSES', params: {} },
    }]);
    assert.match(html, /&lt;script&gt;bad\(\)&lt;\/script&gt;/);
    assert.match(html, /&lt;img src=x onerror=bad\(\)&gt;/);
    assert.match(html, /Navigation is unavailable in preview/);
    assert.doesNotMatch(html, /<script|<img|href=|<a\b/);
});

test('preview turns preserve cards through switching, reopening, and session cleanup', async () => {
    const respond = async (_id, request) => buildPreviewResponse(request.message).data;
    const api = createPreviewHistoryTransport({ respond });
    const chat = createChatState(api.send, api);
    chat.setDraft(previewPrompts[0]);
    assert.equal(await chat.send('/student/schedule'), true);
    const firstId = chat.getSnapshot().conversationId;
    assert.equal(chat.getSnapshot().messages.at(-1).cards[0].type, 'schedule');
    await chat.selectConversation();
    chat.setDraft(previewPrompts[3]);
    assert.equal(await chat.send('/profile'), true);
    assert.equal(chat.getSnapshot().messages.at(-1).cards[0].type, 'statistics');
    await chat.selectConversation(firstId);
    assert.equal(chat.getSnapshot().messages.at(-1).cards[0].type, 'schedule');

    chat.reset();
    assert.deepEqual(chat.getSnapshot().messages, []);
    assert.deepEqual(chat.getSnapshot().conversations, []);
    const freshAccount = createPreviewHistoryTransport({ respond });
    await assert.rejects(freshAccount.get(firstId), /Conversation not found/);
});
