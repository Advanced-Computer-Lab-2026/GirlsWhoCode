import test from 'node:test';
import assert from 'node:assert/strict';
import { createSlotAlternativesTool } from './slotAlternativesTool.js';
import { readTools } from './index.js';
import { createToolRegistry } from '../../agent/toolRegistry.js';
import { provenanceSchema } from '../../history/schemas.js';
const id = n => String(n).repeat(24);
const context = { id: id(1), actor: 'advising_student', studentId: id(2), conversationId: id(3) };
const args = { termId: id(4), courseOfferingId: id(5), currentSlotId: id(6) };
function fixture() {
    let identity = { id: context.id, actor: context.actor, studentId: context.studentId };
    let date = new Date('2026-12-07'), pending = false;
    const slot = (n, group, day, startTime, endTime, count = 0) => ({
        _id: id(n), type: 'LECTURE', groupNumber: group, day, startTime, endTime,
        room: 'A', maximumCapacity: 10, assignedStudentCount: count,
    });
    const schedule = { _id: id(7), studentId: context.studentId, academicTermId: args.termId,
        scheduleType: 'ADVISING', state: 'READY_FOR_STUDENT_REVIEW', version: 1,
        courseAssignments: [{ courseOfferingId: args.courseOfferingId, assignedSlotIds: [args.currentSlotId] },
            { courseOfferingId: id('a'), assignedSlotIds: [id('b')] }] };
    const source = { _id: args.courseOfferingId, academicTermId: args.termId, isPublished: true,
        courseId: { courseCode: 'CS101', name: 'Programming' }, slots: [
            slot(6,1,1,'09:00','10:00',2), slot(8,2,2,'09:00','10:00'), slot(9,2,3,'09:00','10:00'),
            slot('c',3,4,'09:00','10:00',10), slot('d',4,5,'09:00','10:00')] };
    const other = { _id: id('a'), academicTermId: args.termId, isPublished: true,
        slots: [slot('b',1,5,'09:30','10:30',1)] };
    const runtime = createSlotAlternativesTool({
        resolveIdentity: async () => identity, now: () => date,
        readRecords: async () => ({ schedule, term: { _id: args.termId, advisingDeadline: new Date('2026-12-10') },
            offerings: [source,other], pending }),
        readSchedule: async () => schedule,
    });
    return { ...runtime, schedule, source, execute: (a=args,c=context) => runtime.tool.execute(a,c),
        revoke: () => { identity = null; }, close: () => { date = new Date('2026-12-11'); }, duplicate: () => { pending = true; } };
}
test('slot alternatives registered only for advising students', () => {
    const r = createToolRegistry(readTools);
    assert.equal(r.listForActor('advising_student').length,10);
    assert.ok(r.listForActor('advising_student').some(t => t.function.name === 'get_slot_alternatives'));
    for (const actor of ['normal_student','advisor','coordinator','administrator'])
        assert.ok(!r.listForActor(actor).some(t => t.function.name === 'get_slot_alternatives'));
});
test('whole groups, real IDs, full and clashing alternatives, no write action', async () => {
    const f = fixture(), r = await f.execute();
    assert.equal(r.success,true,JSON.stringify(r));
    assert.equal(r.pendingAction,null);
    assert.deepEqual(r.data.alternatives[0].slotIds,[id(8),id(9)]);
    assert.equal(r.data.alternatives[0].available,true);
    assert.deepEqual(r.data.alternatives[1].reasons,['GROUP_FULL']);
    assert.deepEqual(r.data.alternatives[2].reasons,['TIMETABLE_CLASH']);
    assert.ok(provenanceSchema.safeParse(r.data.provenance).success);
    assert.equal(await f.revalidatePermission({ownerId:context.id,reference:r.data.provenance.references[0]}),true);
});
test('reject other roles, spoofed student and unassigned slot', async () => {
    const f = fixture();
    assert.equal((await f.execute(args,{...context,actor:'normal_student'})).error.code,'FORBIDDEN');
    assert.equal((await f.execute(args,{...context,studentId:id(9)})).error.code,'FORBIDDEN');
    assert.equal((await f.execute({...args,currentSlotId:id(8)})).error.code,'SLOT_NOT_AVAILABLE');
    assert.equal((await f.execute({...args,studentId:id(2)})).error.code,'VALIDATION_ERROR');
});
test('deadline and reopened schedule block retrieval', async () => {
    const f = fixture(); f.close();
    assert.equal((await f.execute()).error.code,'ADVISING_CLOSED');
    const g = fixture(); g.schedule.state = 'DRAFT';
    assert.equal((await g.execute()).error.code,'SLOT_NOT_AVAILABLE');
});
test('duplicate pending request is reported without offering to submit again', async () => {
    const f = fixture(); f.duplicate();
    const r = await f.execute();
    assert.equal(r.data.pendingRequestExists,true);
    assert.equal(r.data.canSubmitRequest,false);
});
test('history invalidated after capacity changes or revoked identity', async () => {
    const f = fixture(), r = await f.execute();
    const ref = r.data.provenance.references[0];
    f.source.slots[1].assignedStudentCount = 10;
    assert.equal(await f.revalidatePermission({ownerId:context.id,reference:ref}),false);
    f.revoke();
    assert.equal((await f.execute()).error.code,'FORBIDDEN');
});
