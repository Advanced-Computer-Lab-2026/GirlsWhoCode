import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { createAgentService } from './agentService.js';
import { createToolRegistry } from './toolRegistry.js';
import { toolSuccess, toolFailure } from '../toolContracts.js';

const ID = '507f1f77bcf86cd799439011';
const context = { id: ID, actor: 'advising_student', studentId: ID, conversationId: ID };
const read = { name: 'get_my_schedule', description: 'Get schedule.', allowedActors: ['advising_student'], kind: 'read', inputSchema: z.strictObject({}), execute: async () => toolSuccess({ course: 'CSEN501' }) };
const second = { ...read, name: 'get_my_registered_courses', execute: async () => toolSuccess({ course: 'CSEN502' }) };
const preview = { id: ID, type: 'SUBMIT_SLOT_CHANGE_REQUEST', title: 'Submit request', summary: 'Proposed tutorial change.', details: [], status: 'PENDING', expiresAt: '2030-01-01T00:00:00Z' };
const proposal = { ...read, name: 'propose_slot_change_request', kind: 'proposal', execute: async () => toolSuccess({}, { pendingAction: preview }) };
const finish = (content = 'Done') => ({ content, toolCalls: [], finishReason: 'stop', usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 } });
const call = (name = read.name, id = 'call1', args = '{}') => ({ ...finish(''), finishReason: 'tool_calls', toolCalls: [{ id, name, arguments: args }] });
function setup(responses, definitions = [read, second], options = {}) {
    const requests = [];
    const provider = { complete: async request => { requests.push(request); const next = responses[requests.length - 1]; if (next instanceof Error) throw next; return next; } };
    const agent = createAgentService({ provider, registry: createToolRegistry(definitions), ...options });
    return { requests, run: (extra = {}) => agent.run({ message: 'Show my classes', context, ...extra }) };
}

test('answers a general question without calling tools', async () => {
    const s = setup([finish('Hello')]); const r = await s.run();
    assert.equal(r.content, 'Hello'); assert.equal(r.toolCalls, 0); assert.equal(r.iterations, 1);
});
test('executes two dynamically selected tools and returns grounded result', async () => {
    const s = setup([call(), call(second.name, 'call2'), finish('CSEN501 and CSEN502')]); const r = await s.run();
    assert.equal(r.content, 'CSEN501 and CSEN502'); assert.equal(r.toolCalls, 2); assert.equal(r.iterations, 3);
    assert.equal(r.usage.totalTokens, 45); assert.deepEqual(r.executedToolNames, [read.name, second.name]);
    assert.match(s.requests[1].messages.at(-1).content, /CSEN501/); assert.match(s.requests[2].messages.at(-1).content, /CSEN502/);
});
test('includes role instructions and filters provider tools', async () => {
    const s = setup([finish()], [read, { ...second, allowedActors: ['administrator'] }]); await s.run();
    assert.match(s.requests[0].messages[0].content, /Role: advising_student/); assert.deepEqual(s.requests[0].tools.map(t => t.function.name), [read.name]);
});
test('invalid context never reaches provider', async () => {
    const s = setup([finish()]); await assert.rejects(s.run({ context: {} }), e => e.code === 'FORBIDDEN'); assert.equal(s.requests.length, 0);
});
test('student must have studentId', async () => {
    const s = setup([finish()]); await assert.rejects(s.run({ context: { ...context, studentId: undefined } }), e => e.code === 'FORBIDDEN');
});
test('rejects empty user input', async () => {
    const s = setup([finish()]); await assert.rejects(s.run({ message: ' ' }), e => e.code === 'VALIDATION_ERROR');
});
test('page context stays user data, not system instructions', async () => {
    const s = setup([finish()]); await s.run({ pageContext: { pathname: '/student/schedule' } });
    assert.equal(s.requests[0].messages[1].role, 'user'); assert.match(s.requests[0].messages[1].content, /student\/schedule/);
});
test('ignores unverified history and marks turn for revalidation', async () => {
    const s = setup([finish()]); const r = await s.run({ history: [{ role: 'assistant', content: 'SECRET' }] });
    assert.equal(s.requests[0].messages.length, 2); assert.equal(r.requiresPermissionRevalidation, true);
});
test('unauthorized model tool cannot execute', async () => {
    let executed = false; const admin = { ...read, allowedActors: ['administrator'], execute: async () => { executed = true; return toolSuccess({}); } };
    const s = setup([call(), finish('Invented success')], [admin]); const r = await s.run();
    assert.equal(executed, false); assert.equal(r.stopReason, 'tool_failure'); assert.doesNotMatch(r.content, /Invented success/);
});
test('invalid arguments are rejected by registry', async () => {
    const s = setup([call(read.name, 'call1', '{"studentId":"spoof"}'), finish()]); const r = await s.run();
    assert.equal(r.stopReason, 'tool_failure'); assert.match(s.requests[1].messages.at(-1).content, /VALIDATION_ERROR/);
});
test('stops immediately on action proposal', async () => {
    const s = setup([call(proposal.name)], [proposal]); const r = await s.run();
    assert.deepEqual(r.pendingAction, preview); assert.equal(r.stopReason, 'confirmation_required'); assert.equal(s.requests.length, 1); assert.match(r.content, /confirm or cancel/);
});
test('does not send cards to the provider', async () => {
    const card = { type: 'course', title: 'Private UI card', data: {} };
    const s = setup([call(), finish()], [{ ...read, execute: async () => toolSuccess({ course: 'CSEN501' }, { cards: [card] }) }]);
    const r = await s.run(); assert.deepEqual(r.cards, [card]); assert.doesNotMatch(s.requests[1].messages.at(-1).content, /Private UI card/);
    assert.equal(JSON.parse(s.requests[1].messages.at(-1).content).uiCardsAttached, true);
    assert.match(s.requests[0].messages[0].content, /do not repeat card rows or lists/);
});
test('stops at tool call limit', async () => {
    const s = setup([call(), call(second.name, 'call2')], [read, second], { limits: { MAX_TOOL_CALLS: 1 } }); const r = await s.run();
    assert.equal(r.toolCalls, 1); assert.equal(r.stopReason, 'tool_limit');
});
test('stops at iteration limit', async () => {
    const s = setup([call()], [read], { limits: { MAX_ITERATIONS: 1 } }); const r = await s.run(); assert.equal(r.stopReason, 'iteration_limit');
});
test('rejects duplicate call IDs', async () => {
    const s = setup([call(), call()]); await assert.rejects(s.run(), /duplicate tool call/);
});
test('rejects unsupported parallel calls', async () => {
    const response = call(); response.toolCalls.push(call(second.name, 'call2').toolCalls[0]);
    const s = setup([response]); await assert.rejects(s.run(), /unsupported tool-call/);
});
test('rejects malformed provider response', async () => {
    const s = setup([{}]); await assert.rejects(s.run(), /invalid response/);
});
test('handles truncated model output', async () => {
    const s = setup([{ ...finish('Incomplete'), finishReason: 'length' }]); assert.equal((await s.run()).stopReason, 'incomplete_response');
});
test('bounds serialized provider input', async () => {
    const s = setup([finish()], [read], { maxInputBytes: 1 }); assert.equal((await s.run()).stopReason, 'input_limit'); assert.equal(s.requests.length, 0);
});
test('propagates provider failures', async () => {
    const s = setup([new Error('Provider unavailable')]); await assert.rejects(s.run(), /Provider unavailable/);
});
test('pre-aborted request never reaches provider', async () => {
    const controller = new AbortController(); controller.abort(); const s = setup([finish()]);
    await assert.rejects(s.run({ signal: controller.signal }), /cancelled/); assert.equal(s.requests.length, 0);
});
test('whole-turn deadline bounds a noncooperative provider', async () => {
    const agent = createAgentService({ provider: { complete: () => new Promise(resolve => setTimeout(() => resolve(finish()), 80)) }, registry: createToolRegistry([]), limits: { REQUEST_TIMEOUT_MS: 10 } });
    await assert.rejects(agent.run({ context, message: 'Hello' }), /timed out/);
});
test('failed tool cannot cause fabricated success', async () => {
    const s = setup([call(), finish('Successfully changed schedule')], [{ ...read, execute: async () => toolFailure('FORBIDDEN', 'Denied') }]);
    assert.doesNotMatch((await s.run()).content, /Successfully/);
});

test('proposal-only introduction instructions exclude unavailable read capabilities', async () => {
    const s = setup([finish('Hello')], [proposal], { proposalOnly: true });
    await s.run({ message: 'Introduce yourself' });
    const prompt = s.requests[0].messages[0].content;
    assert.match(prompt, /Academic read tools are not available/);
    assert.match(prompt, /When introducing yourself/);
    assert.doesNotMatch(prompt, /Help with their authorized schedule, academic history/);
});
test('limited mode with no tools describes general conversation only', async () => {
    const s = setup([finish('Hello')], [], { proposalOnly: true });
    await s.run({ message: 'What can you do?' });
    assert.equal(s.requests[0].tools.length, 0);
    assert.match(s.requests[0].messages[0].content, /If no proposal tools are listed, only general conversation is supported/);
});

const ref = (recordId = ID, permission = 'snapshot') => ({ resource: 'schedule', recordId, permission });
const withReadRefs = (tool, references) => ({ ...tool, execute: async () => toolSuccess({ course: 'CSEN501', provenance: { kind: 'protected', references } }) });
const collect = { collectReadProvenance: true };

test('collects trusted read provenance without exposing metadata to provider', async () => {
    const s = setup([call(), finish()], [withReadRefs(read, [ref()])], collect);
    const result = await s.run();
    assert.deepEqual(result.readProvenance, { kind: 'protected', references: [ref()] });
    assert.equal(result.readProvenanceComplete, true);
    assert.equal(result.successfulReads, 1);
    assert.doesNotMatch(s.requests[1].messages.at(-1).content, /provenance|snapshot/);
});
test('unions references across reads and preserves distinct snapshot permissions', async () => {
    const s = setup([call(), call(second.name, 'call2'), finish()], [withReadRefs(read, [ref()]), withReadRefs(second, [ref(), ref(ID, 'changed')])], collect);
    assert.deepEqual((await s.run()).readProvenance.references, [ref(), ref(ID, 'changed')]);
});
test('missing provenance fails closed before exposing read data to provider', async () => {
    const s = setup([call(), finish('invented answer')], [read], collect);
    const result = await s.run();
    assert.equal(result.readProvenanceComplete, false);
    assert.equal(result.stopReason, 'tool_failure');
    assert.equal(result.readProvenance, null);
    assert.doesNotMatch(s.requests[1].messages.at(-1).content, /CSEN501/);
});
test('read references survive a subsequent proposal', async () => {
    const s = setup([call(), call(proposal.name, 'call2')], [withReadRefs(read, [ref()]), proposal], collect);
    const result = await s.run();
    assert.deepEqual(result.readProvenance.references, [ref()]);
    assert.equal(result.pendingAction.id, preview.id);
});
test('public empty read results are tracked without inventing protected references', async () => {
    const s = setup([call(), finish()], [{ ...read, execute: async () => toolSuccess({ matches: [], provenance: { kind: 'public' } }) }], collect);
    const result = await s.run();
    assert.equal(result.successfulReads, 1);
    assert.equal(result.readProvenanceComplete, true);
    assert.equal(result.readProvenance, null);
});
test('oversized provenance union fails closed', async () => {
    const refs = Array.from({ length: 101 }, (_, i) => ref(ID, `snapshot-${i}`));
    const s = setup([call(), finish()], [withReadRefs(read, refs)], collect);
    assert.equal((await s.run()).readProvenanceComplete, false);
    assert.doesNotMatch(s.requests[1].messages.at(-1).content, /CSEN501/);
});


const academic = { academicMode: true, collectReadProvenance: true, maxInputBytes: 96 * 1024 };
test('academic mode preserves general conversation and classifies no-tool turns as public', async () => {
    const s = setup([finish('Purple')], [withReadRefs(read, [ref()]), proposal], academic);
    const r = await s.run({ message: 'What is my favorite color?', publicHistory: [{ role: 'user', content: 'My favorite color is purple' }] });
    assert.equal(r.requiresPermissionRevalidation, false);
    assert.equal(r.toolCalls, 0);
    assert.match(s.requests[0].messages[1].content, /purple/);
    assert.match(s.requests[0].messages[0].content, /Only the supplied tools/);
});
test('academic mode uses read results to prepare a proposal and stops before execution', async () => {
    const s = setup([call(), call(proposal.name, 'call2')], [withReadRefs(read, [ref()]), proposal], academic);
    const r = await s.run();
    assert.equal(r.stopReason, 'confirmation_required');
    assert.equal(r.pendingAction.id, preview.id);
    assert.equal(r.requiresPermissionRevalidation, true);
    assert.equal(s.requests.length, 2);
    assert.match(s.requests[1].messages.at(-1).content, /CSEN501/);
});
test('academic mode accommodates two bounded large read results', async () => {
    const large = tool => ({ ...tool, execute: async () => toolSuccess({ payload: 'x'.repeat(22000), provenance: { kind: 'protected', references: [ref()] } }) });
    const s = setup([call(), call(second.name, 'call2'), finish('Verified')], [large(read), large(second)], academic);
    const r = await s.run();
    assert.equal(r.content, 'Verified');
    assert.equal(r.successfulReads, 2);
    assert.equal(r.requiresPermissionRevalidation, true);
});
test('academic mode cannot be enabled without provenance or with conflicting modes', () => {
    assert.throws(() => setup([], [], { academicMode: true }), /requires protected read provenance/);
    assert.throws(() => setup([], [], { ...academic, proposalOnly: true }), /conflicting mode/);
});

test('academic mode explains a duplicate after authorized retrieval without another provider call', async () => {
    const denied = { ...proposal, execute: async () => toolFailure('SLOT_CHANGE_ALREADY_PENDING', 'private internal error') };
    const s = setup([call(), call(proposal.name, 'call2')], [withReadRefs(read, [{ ...ref(), resource: 'mochi-student-schedule' }]), denied], academic);
    const r = await s.run();
    assert.match(r.content, /already have a pending slot-change request/);
    assert.doesNotMatch(r.content, /private internal error/);
    assert.equal(r.stopReason, 'tool_failure'); assert.equal(r.pendingAction, null);
    assert.equal(r.readProvenance.kind, 'protected'); assert.equal(s.requests.length, 2);
});
test('academic mode suppresses raw object IDs in generated answers but preserves tool data', async () => {
    const s = setup([call(), finish(`Course CSEN501 (ID ${ID})`)], [withReadRefs(read, [ref()])], academic);
    const r = await s.run(); assert.doesNotMatch(r.content, new RegExp(ID)); assert.match(r.content, /CSEN501/);
    assert.equal(r.readProvenance.kind, 'protected');
});
test('academic term ambiguity returns a fixed clarification without another provider call', async () => {
    const lookup = { ...read, name: 'resolve_academic_term', execute: async () => toolFailure('TERM_SELECTION_REQUIRED', 'internal details') };
    const s = setup([call(lookup.name)], [lookup], academic); const r = await s.run();
    assert.equal(r.stopReason, 'term_selection_required'); assert.match(r.content, /academic year and season/);
    assert.doesNotMatch(r.content, /internal details/); assert.equal(s.requests.length, 1);
});


test('timing diagnostics include only safe stage metadata', async () => {
    const events = [];
    const s = setup([call(), finish()], [read], { diagnostics: event => events.push(event) });
    await s.run();
    assert.deepEqual(events.map(({ stage, outcome }) => [stage, outcome]), [['provider', 'ok'], ['tool', 'ok'], ['provider', 'ok']]);
    assert.equal(events[1].toolName, read.name);
    for (const event of events) {
        assert.ok(event.elapsedMs >= 0);
        assert.ok(Object.keys(event).every(key => ['stage', 'outcome', 'iteration', 'elapsedMs', 'toolName'].includes(key)));
    }
});

test('timing diagnostics distinguish rate limiting and cannot break the turn', async () => {
    const events = [];
    const failure = Object.assign(new Error('private error'), { code: 'RATE_LIMITED', status: 429 });
    const s = setup([failure], [read], { diagnostics: event => { events.push(event); throw new Error('logger failed'); } });
    await assert.rejects(s.run(), error => error === failure);
    assert.equal(events[0].outcome, 'rate_limited');
    assert.equal(s.requests.length, 1);
});

test('fresh card navigation must match the originating trusted read and term', async () => {
    const card = { type: 'schedule', title: 'Weekly schedule', data: { sessions: [] }, navigation: { target: 'MY_SCHEDULE', params: { termId: ID } } };
    const provenance = { kind: 'protected', references: [{ resource: 'mochi-student-schedule', recordId: ID, permission: `own:advising_student:${'a'.repeat(64)}` }] };
    const invalid = { ...card, navigation: { ...card.navigation, params: { termId: 'a'.repeat(24) } } };
    const tool = { ...read, execute: async () => toolSuccess({ term: { id: ID }, provenance }, { cards: [card, invalid] }) };
    const s = setup([call(), finish()], [tool], academic);
    assert.deepEqual((await s.run()).cards, [card]);
});


test('simple and paraphrased requests both use dynamic tool selection', async () => {
    for (const message of ['Show me my weekly schedule.', 'Could you tell me when my classes are this week?']) {
        const s = setup([call(), finish('Verified timetable')], [withReadRefs(read, [ref()])], { ...academic, enforceEvidence: true });
        const r = await s.run({ message });
        assert.equal(s.requests.length, 2);
        assert.equal(r.toolCalls, 1);
        assert.equal(r.content, 'Verified timetable');
    }
});

test('production policy rejects unsupported prose regardless of wording or language', async () => {
    for (const message of ['What is my GPA?', 'What is my cumulative average?', 'معدلي كام؟', 'And mine?']) {
        const s = setup([finish('Your cumulative average is 3.5.'), finish('Your cumulative average is 3.5.')], [read], { ...academic, enforceEvidence: true });
        const r = await s.run({ message });
        assert.equal(r.stopReason, 'unverified_academic_response');
        assert.doesNotMatch(r.content, /3.5/);
    }
});

test('compound questions retain dynamic LLM tool selection', async () => {
    const s = setup([call(), finish('Verified')], [withReadRefs(read, [ref()])], academic);
    const r = await s.run({ message: 'Show my schedule and find alternative slots.' });
    assert.equal(r.content, 'Verified');
    assert.equal(s.requests.length, 2);
});

test('academic mode rejects unsupported personal academic claims without retrieval', async () => {
    const s = setup([finish('You have 5 courses totaling 15 credit hours.')], [read], academic);
    const r = await s.run({ message: 'How many courses am I taking?' });
    assert.equal(r.stopReason, 'unverified_academic_response');
    assert.doesNotMatch(r.content, /15 credit hours/);
    assert.equal(r.toolCalls, 0);
});

test('simple count requests are no longer answered by a shortcut', async () => {
    const tool = { ...read, name: 'get_my_remaining_courses' };
    const s = setup([call(tool.name), finish('Two verified courses remain.')], [withReadRefs(tool, [ref()])], { ...academic, enforceEvidence: true });
    const r = await s.run({ message: 'How many required courses do I still need to complete?' });
    assert.equal(r.iterations, 2);
    assert.equal(r.toolCalls, 1);
    assert.equal(r.readProvenance.kind, 'protected');
});


test('production retries contextual prose through dynamically selected fresh tools', async () => {
    const history = [{ role: 'user', content: 'Show my registered courses' },
        { role: 'assistant', content: 'You have CSEN501 and CSEN502.' }];
    const s = setup([finish('Unverified draft'), call(second.name), finish('Verified follow-up')],
        [withReadRefs(read, [ref()]), withReadRefs(second, [ref()])],
        { ...academic, enforceEvidence: true });
    const r = await s.run({ message: 'What about the other one?', publicHistory: history });
    assert.equal(r.content, 'Verified follow-up');
    assert.equal(r.stopReason, 'completed');
    assert.deepEqual(r.executedToolNames, [second.name]);
    assert.equal(r.iterations, 3);
    assert.equal(r.readProvenance.kind, 'protected');
    assert.match(s.requests[1].messages[0].content, /call the appropriate authorized tool now/);
    assert.match(s.requests[1].messages[2].content, /CSEN501/);
    assert.doesNotMatch(JSON.stringify(s.requests[1].messages), /Unverified draft/);
});

test('production contextual retry fails closed if model still skips retrieval', async () => {
    const s = setup([finish('Invented 3.5'), finish('Invented 4.0')],
        [withReadRefs(read, [ref()])], { ...academic, enforceEvidence: true });
    const r = await s.run({ message: 'And mine?', publicHistory: [{ role: 'user', content: 'What is GPA?' }] });
    assert.equal(r.stopReason, 'unverified_academic_response');
    assert.equal(r.toolCalls, 0);
    assert.equal(r.iterations, 2);
    assert.doesNotMatch(r.content, /3\.5|4\.0/);
});


test('academic denial is a fixed safe response without retrying an unauthorized tool', async () => {
    const admin = { ...read, allowedActors: ['administrator'] };
    const s = setup([call()], [admin], academic);
    const r = await s.run();
    assert.equal(r.stopReason, 'permission_denied');
    assert.match(r.content, /does not permit/);
    assert.equal(s.requests.length, 1);
    assert.deepEqual(r.cards, []);
});

test('provider payload failure returns a safe narrowing response', async () => {
    const error = Object.assign(new Error('Provider private details'), { payloadTooLarge: true });
    const s = setup([error], [read], academic);
    const r = await s.run();
    assert.equal(r.stopReason, 'provider_payload_limit');
    assert.match(r.content, /narrow/);
    assert.doesNotMatch(r.content, /private details/);
});

 test('production retries a fresh record question with required dynamic tool selection', async () => {
    const s = setup([finish('Unverified draft'), call(second.name), finish('Verified courses')],
        [withReadRefs(second, [ref()])], { ...academic, enforceEvidence: true });
    const r = await s.run({ message: 'Show me my registered courses.' });
    assert.equal(s.requests[1].toolChoice, 'required');
    assert.equal(s.requests[2].toolChoice, 'auto');
    assert.equal(r.content, 'Verified courses');
    assert.deepEqual(r.executedToolNames, [second.name]);
});

test('production capability choice returns only server-authored role-filtered help', async () => {
    const s = setup([call('describe_mochi_capabilities')], [read, { ...second, allowedActors: ['administrator'] }], { ...academic, enforceEvidence: true });
    const r = await s.run({ message: 'Hello Mochi, what can you help me with?' });
    assert.match(r.content, /Your schedule/);
    assert.doesNotMatch(r.content, /registered courses/);
    assert.equal(r.toolCalls, 0);
    assert.equal(r.requiresPermissionRevalidation, false);
});


test('production recovers a lookup-only answer without repeating the lookup', async () => {
    for (const name of ['resolve_academic_term', 'find_advising_student']) {
        const lookup = withReadRefs({ ...read, name }, [ref()]);
        const s = setup([call(name), finish('Unverified old schedule'),
            call(read.name, 'call2'), finish('Fresh schedule')],
            [lookup, withReadRefs(read, [ref()])], { ...academic, enforceEvidence: true });
        const r = await s.run({ message: 'Show me my weekly schedule.', publicHistory: [
            { role: 'user', content: 'Show my schedule' },
            { role: 'assistant', content: 'Earlier schedule' },
        ] });
        assert.equal(r.stopReason, 'completed');
        assert.equal(r.content, 'Fresh schedule');
        assert.deepEqual(r.executedToolNames, [name, read.name]);
        assert.equal(s.requests[2].toolChoice, 'required');
        assert.ok(s.requests[2].messages.some(m => m.role === 'tool'));
        assert.doesNotMatch(JSON.stringify(s.requests[2].messages), /Unverified old schedule/);
    }
});

test('lookup-only recovery remains bounded and does not imply permission denial', async () => {
    const lookup = withReadRefs({ ...read, name: 'resolve_academic_term' }, [ref()]);
    const s = setup([call(lookup.name), finish('Unsupported schedule'), finish('Still unsupported')],
        [lookup, read], { ...academic, enforceEvidence: true });
    const r = await s.run({ message: 'Show my schedule' });
    assert.equal(r.stopReason, 'unverified_academic_response');
    assert.equal(r.iterations, 3);
    assert.deepEqual(r.cards, []);
    assert.doesNotMatch(r.content, /outside your role|assigned scope|Unsupported|Still unsupported/);
});

test('general concept is a safe model-selected response, not unverified record prose', async () => {
    const s = setup([call('explain_academic_concept', 'definition', '{"concept":"gpa"}')], [read], { ...academic, enforceEvidence: true });
    const r = await s.run({ message: 'What is GPA?' });
    assert.match(r.content, /Grade Point Average/);
    assert.equal(r.toolCalls, 0);
    assert.equal(r.requiresPermissionRevalidation, false);
    assert.ok(!s.requests[0].tools.some(t => t.function.name === 'describe_mochi_capabilities'));
});
test('invalid introduction choice is not released for academic data requests', async () => {
    const s = setup([call('describe_mochi_capabilities'), call(read.name, 'fresh'), finish('Verified schedule')], [withReadRefs(read, [ref()])], { ...academic, enforceEvidence: true });
    const r = await s.run({ message: 'Show my schedule' });
    assert.equal(r.content, 'Verified schedule');
    assert.equal(s.requests[1].toolChoice, 'required');
});
test('draft-only failure returns a safe domain explanation', async () => {
    const draftRead = { ...read, name: 'validate_student_schedule', execute: async () => toolFailure('DRAFT_NOT_EDITABLE', 'internal details') };
    const s = setup([call(draftRead.name)], [draftRead], { ...academic, enforceEvidence: true });
    const r = await s.run({ message: 'Validate the schedule' });
    assert.equal(r.stopReason, 'safe_tool_rejection');
    assert.equal(r.safeFailureCode, 'DRAFT_NOT_EDITABLE');
    assert.match(r.content, /open advising draft/);
    assert.doesNotMatch(r.content, /internal details/);
});
test('a mutation request continues to a proposal when the first read is insufficient', async () => {
    const s = setup([call(read.name), finish('Here is the current tutorial.'), call(proposal.name, 'proposal'), finish()], [withReadRefs(read, [ref()]), proposal], { ...academic, enforceEvidence: true });
    const r = await s.run({ message: 'Submit a slot-change request for my tutorial.' });
    assert.equal(r.stopReason, 'confirmation_required');
    assert.equal(r.pendingAction.id, preview.id);
    assert.equal(s.requests.length, 3);
    assert.doesNotMatch(r.content, /Proposed tutorial change/);
});

test('unavailable draft read does not discard independent protected profile evidence', async () => {
    const draft = {...read,name:'validate_student_schedule',execute:async()=>toolFailure('DRAFT_NOT_EDITABLE','private')};
    const profile = withReadRefs({...read,name:'get_student_academic_profile'},[ref()]);
    const s = setup([call(draft.name),call(profile.name,'profile'),finish('Verified profile')],[draft,profile],{...academic,enforceEvidence:true});
    const r = await s.run({message:'Analyze the student profile and validate the draft'});
    assert.equal(r.stopReason,'partial_completed');
    assert.match(r.content,/Verified profile/);
    assert.match(r.content,/open advising draft/);
    assert.doesNotMatch(r.content,/private/);
    assert.equal(r.readProvenance.references.length,1);
});
test('role-qualified capabilities need no provider or records',async()=>{
    const s=setup([], [{...read,name:'get_pending_work',allowedActors:['coordinator']}],{...academic,enforceEvidence:true});
    const r=await s.run({message:'Hello Mochi, what can you help me with as a coordinator?',context:{id:ID,conversationId:ID,actor:'coordinator'}});
    assert.match(r.content,/Pending academic work/);
    assert.equal(s.requests.length,0);
});
test('incomplete admin term input cannot invoke a proposal with invented dates',async()=>{
    let executed=false;
    const adminProposal={...proposal,name:'propose_academic_term_creation',allowedActors:['administrator'],execute:async()=>{executed=true;return toolSuccess({});}};
    const s=setup([call(adminProposal.name)], [adminProposal],{...academic,enforceEvidence:true});
    const r=await s.run({message:'Create a Spring 2028/2029 academic term',context:{id:ID,conversationId:ID,actor:'administrator'}});
    assert.equal(executed,false);
    assert.equal(r.safeFailureCode,'TERM_CREATION_DETAILS_REQUIRED');
    assert.match(r.content,/registration start and end/);
});
