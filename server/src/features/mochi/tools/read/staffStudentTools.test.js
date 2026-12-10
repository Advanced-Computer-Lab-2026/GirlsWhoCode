import test from 'node:test';
import assert from 'node:assert/strict';
import { createStaffStudentTools } from './staffStudentTools.js';
import { readTools } from './index.js';
import { createToolRegistry } from '../../agent/toolRegistry.js';
import { provenanceSchema } from '../../history/schemas.js';
const id = n => String(n).repeat(24);
const context = { id: id(1), actor: 'advisor', conversationId: id(2) };
const studentId = id(3), termId = id(4);
const term = { _id: termId, academicYear: '2026/2027', season: 'WINTER',
    termStartDate: '2026-10-01', termEndDate: '2027-01-15', teachingStartDate: '2026-10-01', teachingEndDate: '2027-01-15' };
function fixture(actor = 'advisor') {
    const auth = { ...context, actor };
    let identity = { id: auth.id, actor };
    let draftOpen = true;
    let assignedAdvisorId = auth.id, planOwner = auth.id, planStatus = 'DRAFT', grade = 'A';
    const student = () => ({ _id: studentId, studentType: 'ADVISING', assignedAdvisorId, studentNumber: '123', major: 'CSE', gpa: 3.2, completedHours: 171, userId: { fullName: 'Student' } });
    const runtime = createStaffStudentTools({
        resolveIdentity: async () => identity,
        readStudent: async key => key === studentId ? student() : null,
        searchDirectory: async options => {
            assert.equal(options.advisorId, actor === 'advisor' ? auth.id : undefined);
            return { data: [student()], meta: { total: 1 } };
        },
        findDrafts: async options => {
            assert.equal(options.advisorId, actor === 'advisor' ? auth.id : undefined);
            return draftOpen && (actor !== 'advisor' || assignedAdvisorId === auth.id) ? [{studentId}] : [];
        },
        hasOpenDraft: async () => draftOpen,
        readHistory: async () => ({ studentId, studentNumber: '123', academicStanding: 'GOOD', availableYears: ['2026/2027'], currentCourses: [] }),
        readYear: async () => ({ studentNumber: '123', academicYear: '2026/2027', results: { WINTER: [{ grade }] } }),
        readEligible: async () => ({ studentId, termId, courses: [{ courseOfferingId: id(5) }] }),
        readCreditHours: async () => ({ studentId, termId, scheduleId: id(6) }),
        validateDraft: async () => ({ studentId, termId, scheduleId: id(6), valid: false, issues: [{ code: 'TIMETABLE_CLASH' }] }),
        readPlan: async () => ({ student: { _id: studentId }, plan: { _id: id(7), status: planStatus, createdByAdvisorId: planOwner, courseAssignments: [] } }),
        getTerm: async key => key === termId ? term : null, listTerms: async () => [term], now: () => new Date('2026-12-07'),
    });
    return { ...runtime, execute: (name, args = { studentId }, ctx = auth) => runtime.tools.find(t => t.name === name).execute(args, ctx),
        auth, closeDraft: () => { draftOpen = false; }, reassign: () => { assignedAdvisorId = id(9); }, revoke: () => { identity = null; },
        changeGrade: () => { grade = 'B'; }, changePlanOwner: () => { planOwner = id(9); },
        submitPlan: () => { planStatus = 'SUBMITTED'; } };
}
test('staff tools registered for advisors and coordinators only', () => {
    const registry = createToolRegistry(readTools);
    assert.equal(registry.listForActor('advisor').length, 9);
    assert.equal(registry.listForActor('coordinator').length, 11);
    assert.equal(registry.listForActor('administrator').length, 4);
    assert.equal(registry.listForActor('advising_student').length, 10);
});
for (const actor of ['advisor', 'coordinator']) {
    test(actor + ': every tool returns protected authorized data without pending actions', async () => {
        const f = fixture(actor);
        for (const tool of f.tools.filter(t => t.allowedActors.includes(actor))) {
            const result = await f.execute(tool.name, tool.name === 'find_advising_student' ? { query: '123' } : tool.name === 'get_assigned_students' ? {} : { studentId });
            assert.equal(result.success, true, JSON.stringify(result));
            assert.equal(result.pendingAction, null);
            assert.ok(provenanceSchema.safeParse(result.data.provenance).success);
            assert.equal(await f.revalidatePermission({ ownerId: f.auth.id, reference: result.data.provenance.references[0] }), true);
        }
    });
}
test('advisor reassignment invalidates access and history', async () => {
    const f = fixture();
    const result = await f.execute('get_student_academic_records');
    f.reassign();
    assert.equal(await f.revalidatePermission({ ownerId: f.auth.id, reference: result.data.provenance.references[0] }), false);
    assert.equal((await f.execute('get_student_eligible_courses')).error.code, 'FORBIDDEN');
    assert.equal((await f.execute('find_advising_student', { query: '123' })).error.code, 'FORBIDDEN');
});
test('private drafts only visible to creating assigned advisor', async () => {
    const f = fixture();
    assert.equal((await f.execute('get_student_graduation_plan')).data.plan.id, id(7));
    f.changePlanOwner();
    assert.equal((await f.execute('get_student_graduation_plan')).data.plan, null);
    const c = fixture('coordinator');
    assert.equal((await c.execute('get_student_graduation_plan')).data.plan, null);
    c.submitPlan();
    assert.equal((await c.execute('get_student_graduation_plan')).data.plan.id, id(7));
});
test('reject role spoofing, unknown students and invalid terms', async () => {
    const f = fixture();
    assert.equal((await f.execute('validate_student_schedule', { studentId, actor: 'coordinator' })).error.code, 'VALIDATION_ERROR');
    assert.equal((await f.execute('validate_student_schedule', { studentId }, { ...context, actor: 'coordinator' })).error.code, 'FORBIDDEN');
    assert.equal((await f.execute('validate_student_schedule', { studentId: id(9) })).error.code, 'FORBIDDEN');
    assert.equal((await f.execute('validate_student_schedule', { studentId, termId: id(9) })).error.code, 'NOT_FOUND');
});
test('changed grades and revoked staff access invalidate history', async () => {
    const f = fixture();
    const result = await f.execute('get_student_academic_records');
    const request = { ownerId: f.auth.id, reference: result.data.provenance.references[0] };
    f.changeGrade();
    assert.equal(await f.revalidatePermission(request), false);
    f.revoke();
    assert.equal((await f.execute('validate_student_schedule')).error.code, 'FORBIDDEN');
});

test('natural lookup resolves only an authorized student and rejects a mismatching name', async () => {
    const f = fixture();
    const r = await f.execute('get_student_academic_profile', {query:'123',expectedName:'Student'});
    assert.equal(r.success,true,JSON.stringify(r));
    assert.equal(r.data.studentNumber,'123');
    assert.equal((await f.execute('get_student_academic_profile', {query:'123',expectedName:'Different Student'})).error.code,'STUDENT_SELECTION_REQUIRED');
    f.reassign();
    assert.equal((await f.execute('get_student_academic_profile', {query:'123'})).error.code,'FORBIDDEN');
});


test('advisor attention listing uses scoped database filtering and page-specific provenance', async () => {
    const requests = [];
    const runtime = createStaffStudentTools({ resolveIdentity: async id => ({ id, actor: 'advisor' }), searchDirectory: async options => {
        requests.push(options);
        return { data: [{ _id: studentId, assignedAdvisorId: context.id, studentNumber: '123', studentUser: { fullName: 'Test Student' }, blockingStep: 'ADVISOR_REVIEW_REQUIRED' }], meta: { total: 12 } };
    } });
    const tool = runtime.tools.find(t => t.name === 'get_assigned_students');
    const r = await tool.execute({ attentionOnly: true, page: 2 }, context);
    assert.equal(r.success, true, JSON.stringify(r));
    assert.equal(r.data.students[0].blockingStep, 'ADVISOR_REVIEW_REQUIRED');
    assert.equal(r.data.totalPages, 2);
    assert.equal(await runtime.revalidatePermission({ ownerId: context.id, reference: r.data.provenance.references[0] }), true);
    assert.ok(requests.every(q => q.advisorId === context.id && q.attentionOnly === true && q.page === 2));
});

test('open-draft discovery is scoped and its references become invalid after closure', async () => {
    for (const actor of ['advisor','coordinator']) {
        const f = fixture(actor);
        const r = await f.execute('find_advising_student', {openDraftOnly:true});
        assert.equal(r.success, true, JSON.stringify(r));
        assert.equal(r.data.matches[0].studentId, studentId);
        assert.equal(r.data.matches[0].scheduleState, 'DRAFT');
        const reference = r.data.provenance.references[0];
        assert.equal(await f.revalidatePermission({ownerId:f.auth.id, reference}), true);
        f.closeDraft();
        assert.equal(await f.revalidatePermission({ownerId:f.auth.id, reference}), false);
        assert.equal((await f.execute('find_advising_student', {openDraftOnly:true})).error.code,'NO_OPEN_ADVISING_DRAFTS');
    }
});
test('staff profile and navigation cards identify the authorized student', async () => {
    const f = fixture('coordinator');
    const profile = await f.execute('get_student_academic_profile');
    assert.equal(profile.data.gpaComparison, 'lower_is_better');
    assert.match(profile.cards[0].title, /Student/);
    assert.equal(profile.cards[0].data.metrics[0].value, 3.2);
    const nav = await f.execute('open_student_academic_records');
    assert.deepEqual(nav.cards[0].navigation, {target:'STUDENT_ACADEMIC_RECORDS',params:{studentId}});
});
