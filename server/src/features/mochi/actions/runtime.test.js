import test from 'node:test';
import assert from 'node:assert/strict';
import { actionMessageContent, actionProvenance, createActionRuntime, createProposalTools } from './runtime.js';
import { createToolRegistry } from '../agent/toolRegistry.js';
import { createAgentService } from '../agent/agentService.js';

const owner = '507f1f77bcf86cd799439011';
const conversationId = '507f1f77bcf86cd799439012';
const actionId = '507f1f77bcf86cd799439013';
const studentId = '507f1f77bcf86cd799439014';
const context = { id: owner, actor: 'administrator', conversationId };
const preview = { id: actionId, type: 'CHANGE_COURSE_PUBLICATION', title: 'Publication', summary: 'Publish offering.', details: [], status: 'PENDING', expiresAt: '2099-01-01T00:00:00Z' };
const args = { offeringId: studentId, isPublished: true };
const name = 'propose_course_publication_change';
const call = { name, arguments: JSON.stringify(args) };

test('only four role-specific proposal tools are registered', () => {
    const registry = createToolRegistry(createProposalTools({}));
    assert.deepEqual(registry.listForActor('administrator').map(t => t.function.name), ['propose_academic_term_creation', name]);
    assert.deepEqual(registry.listForActor('advising_student').map(t => t.function.name), ['propose_slot_change_request', 'propose_slot_change_withdrawal']);
    for (const actor of ['normal_student', 'advisor', 'coordinator']) assert.deepEqual(registry.listForActor(actor), []);
});
test('proposal tool receives validated arguments and authenticated context, never confirms', async () => {
    let count = 0;
    const registry = createToolRegistry(createProposalTools({ async propose(input) {
        count++; assert.deepEqual(input.args, args); assert.deepEqual(input.context, context);
        assert.equal(input.type, preview.type); return preview;
    }, confirm() { assert.fail('LLM must not confirm'); } }));
    assert.deepEqual((await registry.execute(call, context)).pendingAction, preview);
    assert.equal((await registry.execute({ ...call, arguments: JSON.stringify({ ...args, actor: 'administrator' }) }, context)).success, false);
    assert.equal((await registry.execute({ ...call, name: 'confirm' }, context)).success, false);
    assert.equal(count, 1);
});
test('proposal-only agent stops after one proposal without exposing preview to model', async () => {
    const registry = createToolRegistry(createProposalTools({ propose: async () => preview }));
    let requests = 0;
    const provider = { async complete(input) { requests++; assert.match(input.messages[0].content, /Academic read tools are not available/);
        return { content: '', finishReason: 'tool_calls', toolCalls: [{ id: 'call1', ...call }] }; } };
    const result = await createAgentService({ registry, provider, proposalOnly: true }).run({ context, message: 'Publish offering' });
    assert.equal(requests, 1); assert.equal(result.stopReason, 'confirmation_required'); assert.deepEqual(result.pendingAction, preview);
    assert.equal(result.requiresPermissionRevalidation, true);
});
test('runtime routes validation to correct handler and rechecks identity', async () => {
    let identity = { id: owner, actor: 'administrator', studentId: null };
    let row;
    const runtime = createActionRuntime({ resolveIdentity: async () => identity, ownsConversation: async () => true,
        store: { async create(record) { row = { ...record, _id: actionId }; return row; }, async expire() { return null; },
            async findOwned(scope) { return row && Object.entries(scope).every(([k,v]) => row[k] === v) ? row : null; } },
        student: { preview() { assert.fail('Wrong handler'); } },
        admin: { async preview() { return { title: preview.title, summary: preview.summary, details: [] }; } },
    });
    const result = await runtime.service.propose({ context, type: preview.type, args });
    assert.equal(result.id, actionId);
    const permission = { ownerId: owner, conversationId, reference: actionProvenance(actionId).references[0] };
    assert.equal(await runtime.revalidatePermission(permission), true);
    assert.equal(await runtime.revalidatePermission({ ...permission, conversationId: studentId }), false);
    assert.equal(await runtime.revalidatePermission({ ...permission, reference: { ...permission.reference, resource: 'unrelated' } }), false);
    identity = { ...identity, actor: 'coordinator' };
    assert.equal(await runtime.revalidatePermission(permission), false);
});
test('history outcome text is server-derived and does not claim uncertain success', () => {
    assert.match(actionMessageContent(preview), /confirm or cancel/);
    assert.match(actionMessageContent({ ...preview, status: 'SUCCEEDED' }), /completed successfully/);
    assert.match(actionMessageContent({ ...preview, status: 'FAILED' }), /not completed/);
    assert.match(actionMessageContent({ ...preview, status: 'EXECUTING' }), /uncertain/);
    assert.match(actionMessageContent({ ...preview, status: 'CANCELLED' }), /cancelled/);
    assert.match(actionMessageContent({ ...preview, status: 'EXPIRED' }), /expired/);
});

test('duplicate request rejection is mapped to fixed safe tool error', async () => {
    const tool = createProposalTools({ async propose() { throw Object.assign(new Error('private details'), { code: 'SLOT_CHANGE_ALREADY_PENDING' }); } }).find(t => t.name === 'propose_slot_change_request');
    const result = await tool.execute({}, { actor: 'advising_student' });
    assert.equal(result.error.code, 'SLOT_CHANGE_ALREADY_PENDING');
    assert.doesNotMatch(result.error.message, /private details/);
});
