import test from 'node:test';
import assert from 'node:assert/strict';
import { createAdvisingStudentTools } from './advisingStudentTools.js';
import { readTools } from './index.js';
import { createToolRegistry } from '../../agent/toolRegistry.js';
import { provenanceSchema } from '../../history/schemas.js';

const id = n => String(n).repeat(24);
const context = { id: id(1), actor: 'advising_student', studentId: id(2), conversationId: id(3) };
const term = { _id: id(4), academicYear: '2026/2027', season: 'WINTER', termStartDate: '2026-10-01', termEndDate: '2027-01-15', teachingStartDate: '2026-10-01', teachingEndDate: '2027-01-15' };
function fixture() {
    let identity = { id: context.id, actor: context.actor, studentId: context.studentId };
    let balance = 100;
    let status = 'ACCEPTED';
    let gpa = 2.3;
    let historyCalls = 0;
    const runtime = createAdvisingStudentTools({
        resolveIdentity: async () => identity,
        getTerm: async key => key === id(4) ? term : null,
        listTerms: async () => [term], now: () => new Date('2026-12-07'),
        readSummary: async studentId => ({ studentId, gpa, completedHours: 60, currentSemester: 3, major: 'CS' }),
        readHistory: async studentId => { historyCalls++; return { studentId, gpa, records: [{ id: id(6), academicYear: term.academicYear, season: term.season }] }; },
        readRemaining: async studentId => ({ studentId, remainingCourses: [{ courseCode: 'CS101', name: 'Required', courseType: 'CORE', creditHours: 3 }, { courseCode: 'E1', courseType: 'ELECTIVE' }] }),
        readPreferences: async ({ studentId, termId }) => ({ studentId, termId, preferences: { id: id(5) } }),
        readRequests: async () => [{ id: id(6), courseCode: 'CS101', componentType: 'LECTURE', status: 'PENDING', submittedAt: '2026-12-06T23:00:00.000Z' }, { id: id(7), courseCode: 'CS101', componentType: 'LAB', status: 'WITHDRAWN', submittedAt: '2026-12-06T12:00:00.000Z' }],
        readWallet: async () => ({ balance, currency: 'EGP', transactions: [] }),
        readPlan: async () => ({ plan: { _id: id(7), status, courseAssignments: [] } }),
    });
    return { ...runtime, execute: (name, args = {}, ctx = context) => runtime.tools.find(t => t.name === name).execute(args, ctx),
        historyCalls: () => historyCalls, changeGpa: () => { gpa = 2.5; },
        revoke: () => { identity = null; }, changeBalance: () => { balance++; }, draft: () => { status = 'DRAFT'; } };
}
test('student tools registered with correct actor access', () => {
    const registry = createToolRegistry(readTools);
    assert.equal(registry.listForActor('advising_student').length, 10);
    assert.equal(registry.listForActor('normal_student').length, 3);
    assert.equal(registry.listForActor('advisor').length, 9);
});
test('advising tools return protected results and no actions', async () => {
    const f = fixture();
    for (const tool of f.tools) {
        const result = await f.execute(tool.name);
        assert.equal(result.success, true, JSON.stringify(result));
        assert.equal(result.pendingAction, null);
        assert.ok(provenanceSchema.safeParse(result.data.provenance).success);
        assert.equal(await f.revalidatePermission({ ownerId: context.id, reference: result.data.provenance.references[0] }), true);
    }
});
test('reject spoofed identity, unauthorized role, and extra arguments', async () => {
    const f = fixture();
    for (const tool of f.tools) {
        assert.equal((await f.execute(tool.name, { studentId: id(9) })).error.code, 'VALIDATION_ERROR');
        assert.equal((await f.execute(tool.name, {}, { ...context, studentId: id(9) })).error.code, 'FORBIDDEN');
        assert.equal((await f.execute(tool.name, {}, { ...context, actor: 'normal_student' })).error.code, 'FORBIDDEN');
    }
});
test('wallet snapshot invalidated by changes and revocation', async () => {
    const f = fixture();
    const result = await f.execute('get_my_wallet');
    const request = { ownerId: context.id, reference: result.data.provenance.references[0] };
    f.changeBalance();
    assert.equal(await f.revalidatePermission(request), false);
    f.revoke();
    assert.equal((await f.execute('get_my_wallet')).error.code, 'FORBIDDEN');
});
test('graduation drafts hidden; invalid term rejected', async () => {
    const f = fixture();
    f.draft();
    assert.equal((await f.execute('get_my_graduation_plan')).data.acceptedPlan, null);
    assert.equal((await f.execute('get_my_preferences', { termId: id(9) })).error.code, 'NOT_FOUND');
});

test('request cards preserve real status and Cairo submission date without exposing IDs', async () => {
    const result = await fixture().execute('get_my_slot_change_requests');
    assert.deepEqual(result.cards, [{ type: 'request', title: 'Your slot-change requests', data: { requests: [
        { label: 'CS101 · LECTURE', submitted: '2026-12-07', status: 'Pending' },
        { label: 'CS101 · LAB', submitted: '2026-12-06', status: 'Withdrawn' },
    ] }, navigation: { target: 'MY_SLOT_CHANGE_REQUESTS', params: { termId: id(4) } } }]);
});


test('academic summary avoids full transcript and retains protected revalidation', async () => {
    const f = fixture();
    const result = await f.execute('get_my_academic_history');
    assert.equal(result.success, true);
    assert.equal(result.data.gpa, 2.3);
    assert.equal(result.data.completedHours, 60);
    assert.equal(Object.hasOwn(result.data, 'records'), false);
    assert.equal(f.historyCalls(), 0);
    assert.ok(Buffer.byteLength(JSON.stringify(result)) < 1024);
    const ref = result.data.provenance.references[0];
    assert.equal(ref.resource, 'mochi-advising:summary:all');
    assert.equal(await f.revalidatePermission({ ownerId: context.id, reference: ref }), true);
    f.changeGpa();
    assert.equal(await f.revalidatePermission({ ownerId: context.id, reference: ref }), false);
    f.revoke();
    assert.equal((await f.execute('get_my_academic_history', { detail: 'summary' })).error.code, 'FORBIDDEN');
});

test('explicit records and term queries still retrieve detailed history', async () => {
    const f = fixture();
    for (const args of [{ detail: 'records' }, { termId: id(4) }]) {
        const result = await f.execute('get_my_academic_history', args);
        assert.equal(result.success, true);
        assert.equal(result.data.records.length, 1);
        assert.ok(result.data.provenance.references[0].resource.startsWith('mochi-advising:history:'));
        assert.equal(await f.revalidatePermission({ ownerId: context.id, reference: result.data.provenance.references[0] }), true);
    }
    assert.ok(f.historyCalls() > 0);
    assert.equal((await f.execute('get_my_academic_history', { detail: 'invalid' })).error.code, 'VALIDATION_ERROR');
});
