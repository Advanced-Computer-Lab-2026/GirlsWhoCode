import test from 'node:test';
import assert from 'node:assert/strict';
import { createAdminActionHandlers } from './adminActions.js';

const id = n => n.toString(16).padStart(24, '0');
const context = { actor: 'administrator' };
const termArgs = {
    academicYear: '2027/2028', season: 'WINTER', registrationStartDate: '2027-09-01', registrationEndDate: '2027-09-10',
    termStartDate: '2027-09-15', termEndDate: '2028-01-31', teachingStartDate: '2027-09-15', teachingEndDate: '2028-01-15',
    advisingDeadline: '2027-09-08', wholeScheduleSwapDeadline: '2027-09-09',
};
const termInput = { context, type: 'CREATE_ACADEMIC_TERM', args: termArgs };
const publishInput = { context, type: 'CHANGE_COURSE_PUBLICATION', args: { offeringId: id(1), isPublished: true } };
const unpublishInput = { ...publishInput, args: { ...publishInput.args, isPublished: false } };
function setup(published = false) {
    const snapshot = { offering: { _id: id(1), courseId: id(2), academicTermId: id(3), isPublished: published, updatedAt: new Date('2026-12-06T12:00:00Z') },
        course: { courseCode: 'CSEN501' }, term: { academicYear: '2026/2027', season: 'WINTER' } };
    let writes = 0;
    const state = { exists: false, conflict: false, missing: false };
    const deps = {
        termExists: async () => state.exists,
        loadPublication: async (offeringId, current) => state.missing ? null : { ...snapshot, offering: current ?? snapshot.offering },
        checkPublication: async () => { if (state.conflict) throw Object.assign(new Error('Publication restriction.'), { code: published ? 'OFFERING_IN_USE' : 'OFFERING_TIMETABLE_CONFLICT' }); },
        createTerm: async args => { writes++; return { _id: id(4), ...args }; },
        updatePublication: async (offeringId, isPublished, { beforeMutation }) => {
            assert.equal(offeringId, id(1)); await beforeMutation(snapshot.offering); writes++;
            return { ...snapshot.offering, isPublished };
        },
    };
    return { state, snapshot, deps, handlers: createAdminActionHandlers(deps), get writes() { return writes; } };
}
const execute = async (s, input) => s.handlers.execute({ ...input, expectedPreview: await s.handlers.preview(input) });

test('term preview includes every required date without writes', async () => { const s = setup(); const p = await s.handlers.preview(termInput); assert.equal(p.details.length, 10); assert.ok(p.details.some(d => d.value === termArgs.advisingDeadline)); assert.equal(s.writes, 0); });
test('non-administrator cannot preview actions', async () => { const s = setup(); for (const input of [termInput, publishInput]) await assert.rejects(s.handlers.preview({ ...input, context: { actor: 'coordinator' } }), { code: 'FORBIDDEN' }); });
test('rejects malformed year', async () => { const s = setup(); await assert.rejects(s.handlers.preview({ ...termInput, args: { ...termArgs, academicYear: '2027/2029' } }), { code: 'VALIDATION_ERROR' }); });
test('rejects missing required date', async () => { const s = setup(); const { advisingDeadline, ...args } = termArgs; await assert.rejects(s.handlers.preview({ ...termInput, args }), { code: 'VALIDATION_ERROR' }); });
test('uses existing date ordering rules', async () => { const s = setup(); await assert.rejects(s.handlers.preview({ ...termInput, args: { ...termArgs, termEndDate: '2027-01-01' } }), { code: 'VALIDATION_ERROR' }); });
test('rejects duplicate academic term', async () => { const s = setup(); s.state.exists = true; await assert.rejects(s.handlers.preview(termInput), /already exists/); });
test('creates term using domain service after confirmed preview', async () => { const s = setup(); assert.deepEqual(await execute(s, termInput), { success: true, affectedRecordIds: [id(4)] }); assert.equal(s.writes, 1); });
test('duplicate appearing after preview prevents write', async () => { const s = setup(); const expectedPreview = await s.handlers.preview(termInput); s.state.exists = true; assert.deepEqual(await s.handlers.execute({ ...termInput, expectedPreview }), { success: false, noMutation: true }); assert.equal(s.writes, 0); });
test('publication preview identifies current and new statuses', async () => { const s = setup(); const p = await s.handlers.preview(publishInput); assert.equal(p.details.find(d => d.label === 'Current status').value, 'Unpublished'); assert.equal(p.details.find(d => d.label === 'New status').value, 'Published'); assert.equal(s.writes, 0); });
test('rejects nonexistent offering', async () => { const s = setup(); s.state.missing = true; await assert.rejects(s.handlers.preview(publishInput), { code: 'NOT_FOUND' }); });
test('rejects timetable conflicts', async () => { const s = setup(); s.state.conflict = true; await assert.rejects(s.handlers.preview(publishInput), { code: 'OFFERING_TIMETABLE_CONFLICT' }); });
test('rejects unpublication with referencing records', async () => { const s = setup(true); s.state.conflict = true; await assert.rejects(s.handlers.preview(unpublishInput), { code: 'OFFERING_IN_USE' }); });
test('rejects unchanged publication status', async () => { const s = setup(true); await assert.rejects(s.handlers.preview(publishInput), /already has/); });
test('publishes through existing service and guarded preview', async () => { const s = setup(); assert.deepEqual(await execute(s, publishInput), { success: true, affectedRecordIds: [id(1)] }); assert.equal(s.writes, 1); });
test('unpublishes through existing service and guarded preview', async () => { const s = setup(true); assert.deepEqual(await execute(s, unpublishInput), { success: true, affectedRecordIds: [id(1)] }); assert.equal(s.writes, 1); });
test('changed offering version prevents execution', async () => { const s = setup(); const expectedPreview = await s.handlers.preview(publishInput); s.snapshot.offering.updatedAt = new Date('2026-12-06T13:00:00Z'); assert.deepEqual(await s.handlers.execute({ ...publishInput, expectedPreview }), { success: false, noMutation: true }); assert.equal(s.writes, 0); });
test('new publication restriction prevents execution', async () => { const s = setup(true); const expectedPreview = await s.handlers.preview(unpublishInput); s.state.conflict = true; assert.deepEqual(await s.handlers.execute({ ...unpublishInput, expectedPreview }), { success: false, noMutation: true }); assert.equal(s.writes, 0); });
test('requires a confirmed preview', async () => { const s = setup(); await assert.rejects(s.handlers.execute(publishInput), /confirmed preview/); assert.equal(s.writes, 0); });
test('unexpected domain failure remains uncertain', async () => { const s = setup(); const h = createAdminActionHandlers({ ...s.deps, createTerm: async () => { throw new Error('Connection interrupted'); } }); await assert.rejects(h.execute({ ...termInput, expectedPreview: await h.preview(termInput) }), /interrupted/); });
test('incorrect domain result is not reported as success', async () => { const s = setup(); const h = createAdminActionHandlers({ ...s.deps, updatePublication: async () => ({ _id: id(1), isPublished: false }) }); await assert.rejects(h.execute({ ...publishInput, expectedPreview: await h.preview(publishInput) }), /Unverified/); });


test('all administrator operations forward the outer session to validation and domain writes', async () => {
    const session = {};
    for (const input of [termInput, publishInput, unpublishInput]) {
        const s = setup(input === unpublishInput); let validated = false;
        const handlers = createAdminActionHandlers({ ...s.deps,
            termExists: async (_args, tx) => { if (tx) { assert.equal(tx, session); validated = true; } return false; },
            loadPublication: async (_id, current, tx) => { if (tx) { assert.equal(tx, session); validated = true; } return { ...s.snapshot, offering: current ?? s.snapshot.offering }; },
            createTerm: async (args, options) => { assert.equal(options.session, session); return { _id: id(4), ...args }; },
            updatePublication: async (_id, isPublished, options) => { assert.equal(options.session, session); await options.beforeMutation(s.snapshot.offering); return { ...s.snapshot.offering, isPublished }; },
        });
        const result = await handlers.execute({ ...input, expectedPreview: await handlers.preview(input), session });
        assert.equal(result.success, true); assert.equal(validated, true);
    }
});
