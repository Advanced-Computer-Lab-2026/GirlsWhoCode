import test from 'node:test';
import assert from 'node:assert/strict';
import { createStudentActionHandlers } from './studentActions.js';

const id = n => n.toString(16).padStart(24, '0');
const context = { actor: 'advising_student', studentId: id(1) };
const submitInput = { context, type: 'SUBMIT_SLOT_CHANGE_REQUEST', args: { termId: id(2), courseOfferingId: id(3), currentSlotId: id(4), preferenceNote: 'Wednesday if possible' } };
const withdrawInput = { context, type: 'WITHDRAW_SLOT_CHANGE_REQUEST', args: { requestId: id(6) } };
function setup() {
    const snapshot = {
        schedule: { _id: id(5), studentId: id(1), academicTermId: id(2), scheduleType: 'ADVISING', state: 'READY_FOR_STUDENT_REVIEW', courseAssignments: [{ courseOfferingId: id(3), assignedSlotIds: [id(4)] }] },
        term: { _id: id(2), academicYear: '2026/2027', season: 'WINTER', advisingDeadline: new Date('2026-12-10') },
        offering: { _id: id(3), academicTermId: id(2), courseId: { courseCode: 'CSEN501' }, slots: [{ _id: id(4), type: 'TUTORIAL', groupNumber: 2, day: 1, startTime: '10:00', endTime: '11:30' }] },
        request: { _id: id(6), studentId: id(1), scheduleId: id(5), courseOfferingId: id(3), currentSlotId: id(4), status: 'PENDING', preferenceNote: 'Wednesday if possible' },
        slotId: id(4), offeringId: id(3), duplicate: null,
    };
    const session = {}; let writes = 0; let checkedSession;
    const deps = {
        clock: () => new Date('2026-12-06T12:00:00Z'),
        loadSnapshot: async input => { checkedSession = input.session; return snapshot; },
        submit: async (student, args, options) => { assert.equal(student, context.studentId); assert.deepEqual(args, submitInput.args); await options.beforeMutation(session); writes++; return { id: id(7), status: 'PENDING' }; },
        withdraw: async (student, requestId, options) => { assert.equal(student, context.studentId); assert.equal(requestId, id(6)); await options.beforeMutation(session); writes++; return { id: id(6), status: 'WITHDRAWN' }; },
    };
    return { snapshot, deps, session, get writes() { return writes; }, get checkedSession() { return checkedSession; }, handlers: createStudentActionHandlers(deps) };
}
const execute = async (s, input) => s.handlers.execute({ ...input, expectedPreview: await s.handlers.preview(input) });
test('submission preview is read-only and describes request rather than reservation', async () => { const s = setup(); const p = await s.handlers.preview(submitInput); assert.equal(s.writes, 0); assert.match(p.summary, /does not reserve/); assert.match(p.details[2].value, /Monday/); });
test('withdrawal preview identifies the pending request', async () => { const s = setup(); const p = await s.handlers.preview(withdrawInput); assert.equal(p.details.at(-1).value, id(6)); assert.equal(s.writes, 0); });
test('rejects unsupported actor', async () => { const s = setup(); await assert.rejects(s.handlers.preview({ ...submitInput, context: { ...context, actor: 'normal_student' } }), { code: 'FORBIDDEN' }); });
test('rejects injected student identity', async () => { const s = setup(); await assert.rejects(s.handlers.preview({ ...submitInput, args: { ...submitInput.args, studentId: id(99) } }), { code: 'VALIDATION_ERROR' }); });
test('rejects schedule belonging to another student', async () => { const s = setup(); s.snapshot.schedule.studentId = id(99); await assert.rejects(s.handlers.preview(submitInput)); });
test('rejects closed deadline for both actions', async () => { const s = setup(); s.snapshot.term.advisingDeadline = new Date('2026-12-05'); for (const input of [submitInput, withdrawInput]) await assert.rejects(s.handlers.preview(input), /deadline/); });
test('rejects non-review schedule for both actions', async () => { const s = setup(); s.snapshot.schedule.state = 'PROCESSED'; for (const input of [submitInput, withdrawInput]) await assert.rejects(s.handlers.preview(input), /not ready/); });
test('rejects non-pending withdrawal', async () => { const s = setup(); s.snapshot.request.status = 'APPROVED'; await assert.rejects(s.handlers.preview(withdrawInput), /pending/); });
test('rejects foreign withdrawal', async () => { const s = setup(); s.snapshot.request.studentId = id(99); await assert.rejects(s.handlers.preview(withdrawInput)); });
test('rejects existing pending duplicate submission', async () => { const s = setup(); s.snapshot.duplicate = { _id: id(9) }; await assert.rejects(s.handlers.preview(submitInput), e => e.code === 'SLOT_CHANGE_ALREADY_PENDING' && /pending request/.test(e.message)); });
test('rejects unassigned slot', async () => { const s = setup(); s.snapshot.schedule.courseAssignments = []; await assert.rejects(s.handlers.preview(submitInput), /not assigned/); });
test('confirmed submission uses existing domain service with transactional guard', async () => { const s = setup(); assert.deepEqual(await execute(s, submitInput), { success: true, affectedRecordIds: [id(7)] }); assert.equal(s.writes, 1); assert.equal(s.checkedSession, s.session); });
test('confirmed withdrawal uses existing domain service with transactional guard', async () => { const s = setup(); assert.deepEqual(await execute(s, withdrawInput), { success: true, affectedRecordIds: [id(6)] }); assert.equal(s.writes, 1); assert.equal(s.checkedSession, s.session); });
test('changed preview blocks write inside transaction', async () => { const s = setup(); const expectedPreview = await s.handlers.preview(submitInput); s.snapshot.offering.slots[0].day = 3; assert.deepEqual(await s.handlers.execute({ ...submitInput, expectedPreview }), { success: false, noMutation: true }); assert.equal(s.writes, 0); });
test('request status change before mutation blocks withdrawal', async () => { const s = setup(); const expectedPreview = await s.handlers.preview(withdrawInput); s.snapshot.request.status = 'APPROVED'; assert.deepEqual(await s.handlers.execute({ ...withdrawInput, expectedPreview }), { success: false, noMutation: true }); assert.equal(s.writes, 0); });
test('requires confirmed preview', async () => { const s = setup(); await assert.rejects(s.handlers.execute(submitInput), /confirmed preview/); assert.equal(s.writes, 0); });
test('unexpected domain errors remain uncertain', async () => { const s = setup(); const handlers = createStudentActionHandlers({ ...s.deps, submit: async () => { throw new Error('unknown commit outcome'); } }); await assert.rejects(handlers.execute({ ...submitInput, expectedPreview: await handlers.preview(submitInput) }), /unknown commit outcome/); });


test('both student action adapters forward the outer transaction session to domain writes', async () => {
    const s = setup(); const session = {};
    const handlers = createStudentActionHandlers({ ...s.deps,
        submit: async (studentId, args, options) => { assert.equal(options.session, session); await options.beforeMutation(session); return { id: id(7), status: 'PENDING' }; },
        withdraw: async (studentId, requestId, options) => { assert.equal(options.session, session); await options.beforeMutation(session); return { id: id(6), status: 'WITHDRAWN' }; },
    });
    for (const input of [submitInput, withdrawInput]) {
        assert.equal((await handlers.execute({ ...input, expectedPreview: await handlers.preview(input), session })).success, true);
        assert.equal(s.checkedSession, session);
    }
});
