import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { transformSync } from 'rolldown/utils';
import {
    actionPreviewSchema, actionStatuses, actionTypes,
} from '../src/features/mochi/actions/actionPreviewData.js';
import { actionFixtureForPrompt } from '../src/features/mochi/actions/actionPreviewFixtures.js';
import {
    MOCHI_ACTION_STATUSES, MOCHI_ACTION_TYPES, pendingActionSchema,
} from '../../server/src/features/mochi/contracts.js';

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
let MochiActionConfirmation;
try {
    ({ default: MochiActionConfirmation } = await import('../src/features/mochi/actions/MochiActionConfirmation.jsx'));
} finally {
    hooks.deregister();
}

const student = 'ADVISING_STUDENT';
const now = Date.parse('2026-12-07T10:00:00Z');
const id = '507f1f77bcf86cd799439011';
const base = actionFixtureForPrompt('preview submit slot change', student, { id, now }).action;

function render(overrides = {}) {
    return renderToStaticMarkup(createElement(MochiActionConfirmation, {
        action: base, role: student, onOperate: () => {}, ...overrides,
    }));
}

test('all four fictional proposals match shared schemas and require their documented actor', () => {
    const samples = [
        ['preview submit slot change', student, 'SUBMIT_SLOT_CHANGE_REQUEST'],
        ['preview withdraw slot change', student, 'WITHDRAW_SLOT_CHANGE_REQUEST'],
        ['preview create academic term', 'ADMINISTRATOR', 'CREATE_ACADEMIC_TERM'],
        ['preview change course publication', 'ADMINISTRATOR', 'CHANGE_COURSE_PUBLICATION'],
    ];
    assert.deepEqual(Object.keys(actionTypes), MOCHI_ACTION_TYPES);
    assert.deepEqual(actionStatuses, MOCHI_ACTION_STATUSES);
    for (const [prompt, role, type] of samples) {
        const { action } = actionFixtureForPrompt(prompt, role, { id, now });
        assert.equal(action.type, type);
        assert.equal(Date.parse(action.expiresAt) - now, 600_000);
        assert.deepEqual(actionPreviewSchema.parse(action), pendingActionSchema.parse(action));
        assert.equal(actionFixtureForPrompt(prompt, 'NORMAL_STUDENT', { id, now }), null);
        assert.ok(render({ action, role, actionable: true }).includes(actionTypes[type].confirm));
        const live = render({ action, role, preview: false, actionable: true });
        assert.match(live, /Academic action proposal/);
        assert.ok(live.includes(actionTypes[type].confirm), type);
        assert.match(live, /Cancel proposal/);
        const historical = render({ action, role, preview: false });
        assert.match(historical, /Read-only proposal/);
        assert.doesNotMatch(historical, /<button/);
    }
    const admin = actionFixtureForPrompt(samples[2][0], 'ADMINISTRATOR', { id, now }).action;
    assert.equal(render({ action: admin, actionable: true }), '');
    assert.equal(actionFixtureForPrompt('create academic term', 'ADMINISTRATOR', { id, now }), null);
    assert.equal(actionFixtureForPrompt('preview submit slot change / surprise', student, { id, now }), null);
});

test('client and server agree on invalid fields, empty details, and timestamp boundaries', () => {
    for (const input of [
        null, { ...base, id: 'wrong' }, { ...base, type: 'DELETE_TERM' }, { ...base, status: 'UNKNOWN' },
        { ...base, args: {} }, { ...base, title: '' }, { ...base, title: 'x'.repeat(201) },
        { ...base, summary: 'x'.repeat(2001) }, { ...base, details: Array(31).fill({ label: 'A', value: 'B' }) },
        { ...base, details: [{ label: '', value: '' }] }, { ...base, details: [{ label: 'x'.repeat(101), value: '' }] },
        { ...base, details: [{ label: 'A', value: 'x'.repeat(1001) }] },
        { ...base, details: [{ label: 'A', value: 'B', link: 'https://example.invalid' }] },
        { ...base, expiresAt: '2026-02-30T10:00:00Z' }, { ...base, expiresAt: '2026-12-07T10:00:00+00:00' },
        { ...base, expiresAt: 'tomorrow' }, { ...base, expiresAt: '2026-12-07T10:00Z' },
    ]) {
        assert.equal(pendingActionSchema.safeParse(input).success, false);
        assert.equal(actionPreviewSchema.safeParse(input).success, false);
        assert.equal(render({ action: input, actionable: true }), '');
    }
    for (const input of [{ ...base, details: [] }, { ...base, details: [{ label: 'A', value: '' }] },
        { ...base, expiresAt: '2026-12-07T10:00:00.1Z' }]) {
        assert.deepEqual(actionPreviewSchema.parse(input), pendingActionSchema.parse(input));
    }
});

test('renders keyboard-operable buttons, Cairo expiry, and untrusted strings as plain text', () => {
    const markup = render({
        actionable: true,
        action: { ...base, summary: '<script>bad()</script>', details: [{ label: 'Note', value: '<img onerror=bad()>' }] },
    });
    assert.match(markup, /<section[^>]*aria-labelledby=/);
    assert.match(markup, /Fictional action preview/);
    assert.match(markup, /<dl[^>]*>.*<dt>Note<\/dt><dd>&lt;img onerror=bad\(\)&gt;<\/dd>/);
    assert.match(markup, /&lt;script&gt;bad\(\)&lt;\/script&gt;/);
    assert.doesNotMatch(markup, /<script|<img|<form|type="submit"/);
    assert.match(markup, /<time datetime="2026-12-07T10:10:00.000Z">[^<]*12:10[^<]*Cairo<\/time>/i);
    assert.equal((markup.match(/<button[^>]*type="button"/g) ?? []).length, 2);
    assert.match(markup, /Confirm slot-change request/);
    assert.match(markup, /Cancel proposal/);
    assert.match(markup, /role="status"/);
});

test('every lifecycle state has visible status and only eligible pending previews have controls', () => {
    const labels = ['Pending your decision', 'Revalidating', 'Executing', 'succeeded', 'failed', 'cancelled', 'expired'];
    for (const [index, status] of actionStatuses.entries()) {
        const markup = render({ action: { ...base, status }, actionable: true });
        assert.ok(markup.includes(labels[index]), status);
        assert.equal(markup.includes('<button'), status === 'PENDING');
    }
    assert.match(render(), /Read-only proposal/);
    assert.doesNotMatch(render(), /<button/);
    assert.equal((render({ actionable: true, blocked: true, phase: 'confirming' }).match(/<button[^>]*disabled/g) ?? []).length, 2);
    assert.doesNotMatch(render({ actionable: true, pastExpiry: true }), /<button/);
    assert.match(render({ actionable: true, pastExpiry: true }), /Past the displayed expiry/);
    assert.match(render({ actionable: true, phase: 'unknown' }), /outcome is unknown/);
    assert.doesNotMatch(render({ actionable: true, phase: 'conflict' }), /<button/);
});

test('live confirmation cards show live status and keep historical or uncertain proposals read-only', () => {
    const live = { preview: false };
    assert.match(render({ ...live, actionable: true }), /Academic action proposal/);
    assert.match(render({ ...live, actionable: true }), /Confirm slot-change request/);
    assert.match(render(live), /Read-only proposal/);
    assert.doesNotMatch(render(live), /Cancel proposal/);
    assert.match(render({ ...live, actionable: true, phase: 'unknown' }), /outcome is uncertain/);
    assert.doesNotMatch(render({ ...live, actionable: true, phase: 'unknown' }), /Cancel proposal/);
    assert.match(render({ ...live, action: { ...base, status: 'SUCCEEDED' } }), /academic action succeeded/);
});
