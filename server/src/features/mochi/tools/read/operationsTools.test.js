import test from 'node:test';
import assert from 'node:assert/strict';
import { createOperationsTools } from './operationsTools.js';
import { readTools } from './index.js';
import { createToolRegistry } from '../../agent/toolRegistry.js';
import { provenanceSchema } from '../../history/schemas.js';
const id = n => String(n).repeat(24);
const term = { _id: id(4), academicYear: '2026/2027', season: 'WINTER',
    termStartDate: '2026-10-01', termEndDate: '2027-01-15', teachingStartDate: '2026-10-01', teachingEndDate: '2027-01-15' };
function fixture(actor) {
    const context = { id: id(1), actor, conversationId: id(2) };
    let identity = { id: context.id, actor }, published = true, status = 'pending_approval';
    const runtime = createOperationsTools({
        resolveIdentity: async () => identity, getTerm: async key => key === term._id ? term : null,
        listTerms: async () => [term], now: () => new Date('2026-12-07'),
        listOfferings: async (key,page,pageSize,options) => ({ offerings: options?.isPublished === false && published ? [] : [{ _id: id(5), academicTermId: key,
            courseId: { _id: id(6), courseCode: 'CS101', name: 'CS', creditHours: 3 }, isPublished: published }],
            meta: { page, pageSize, total: options?.isPublished === false && published ? 0 : 1, totalPages: options?.isPublished === false && published ? 0 : 1 } }),
        pending: async () => [{ studentId: id(7), workflowStatus: status, blockingStep: 'Approval',
            requests: [{ requestId: id(8), requestType: 'extra_hours', status: 'PENDING', scope: 'selected-term' }] }],
        counts: async () => ({ offerings: 1, published: Number(published), unpublished: Number(!published),
            schedules: { draft: 1, readyForStudentReview: 0, processed: 0 }, templates: 1, institutionWideStudentCount: 3 }),
    });
    return { ...runtime, context, execute: (name,args={},ctx=context) => runtime.tools.find(t => t.name === name).execute(args,ctx),
        revoke: () => { identity = null; }, change: () => { published = !published; status = 'processed'; } };
}
test('operations tools are registered only for intended roles', () => {
    const registry = createToolRegistry(readTools);
    assert.equal(registry.listForActor('coordinator').length, 11);
    assert.equal(registry.listForActor('administrator').length, 4);
    assert.equal(registry.listForActor('advisor').length, 9);
});
for (const actor of ['coordinator','administrator']) {
    test(actor + ': authorized reads return protected records and no action', async () => {
        const f = fixture(actor);
        for (const tool of f.tools.filter(t => t.allowedActors.includes(actor))) {
            const result = await f.execute(tool.name, tool.name === 'get_course_offerings' ? { termId: term._id } : {});
            assert.equal(result.success, true, JSON.stringify(result));
            assert.equal(result.pendingAction, null);
            assert.ok(provenanceSchema.safeParse(result.data.provenance).success);
            for (const reference of result.data.provenance.references)
                assert.equal(await f.revalidatePermission({ ownerId: f.context.id, reference }), true);
        }
    });
}
test('cross-role access, forged actor and malformed arguments rejected', async () => {
    const f = fixture('coordinator');
    assert.equal((await f.execute('get_academic_terms')).error.code,'FORBIDDEN');
    assert.equal((await f.execute('get_academic_terms',{}, {...f.context,actor:'administrator'})).error.code,'FORBIDDEN');
    assert.equal((await f.execute('get_pending_work',{actor:'administrator'})).error.code,'VALIDATION_ERROR');
    assert.equal((await f.execute('get_pending_work',{termId:id(9)})).error.code,'NOT_FOUND');
});
test('offering IDs, pagination, publication change and permission revocation', async () => {
    const f = fixture('administrator');
    const r = await f.execute('get_course_offerings',{termId:term._id,page:2,pageSize:5});
    assert.equal(r.data.offerings[0].offeringId,id(5));
    assert.equal(r.data.pagination.page,2);
    const reference = r.data.provenance.references[0];
    assert.equal(reference.recordId,id(5));
    f.change();
    assert.equal(await f.revalidatePermission({ownerId:f.context.id,reference}),false);
    f.revoke();
    assert.equal((await f.execute('get_academic_terms')).error.code,'FORBIDDEN');
});
test('pending request provenance and aggregate counts reflect current state', async () => {
    const f = fixture('coordinator');
    const r = await f.execute('get_pending_work');
    const reference = r.data.provenance.references[0];
    assert.equal(reference.recordId,id(8));
    const stats = await f.execute('get_workflow_statistics');
    assert.equal(stats.data.statistics.pendingRequests,1);
    assert.equal(stats.cards[0].type,'statistics');
    f.change();
    assert.equal(await f.revalidatePermission({ownerId:f.context.id,reference}),false);
});

test('operations replay shares a snapshot only within one request and rechecks later changes', async () => {
    let reads = 0;
    let year = '2026/2027';
    const runtime = createOperationsTools({
        resolveIdentity: async id => ({ id, actor: 'administrator' }),
        listTerms: async () => { reads++; return [{ ...term, academicYear: year }, { ...term, _id: id(5) }]; },
    });
    const result = await runtime.tools.find(t => t.name === 'get_academic_terms').execute({}, { id: id(1), actor:'administrator', conversationId:id(2) });
    assert.equal(result.success, true);
    reads = 0;
    const requestCache = new Map();
    for (const reference of result.data.provenance.references)
        assert.equal(await runtime.revalidatePermission({ ownerId:id(1), reference, requestCache }), true);
    assert.equal(reads, 1);
    year = '2027/2028';
    assert.equal(await runtime.revalidatePermission({ ownerId:id(1), reference:result.data.provenance.references[0], requestCache:new Map() }), false);
});


test('active term configuration returns one verified term with replayable provenance', async () => {
    const f = fixture('administrator');
    const r = await f.execute('get_academic_terms', { activeOnly: true });
    assert.equal(r.success, true, JSON.stringify(r));
    assert.equal(r.data.terms.length, 1);
    assert.equal(r.data.term.id, term._id);
    assert.equal(await f.revalidatePermission({ ownerId: f.context.id, reference: r.data.provenance.references[0] }), true);
    assert.equal((await f.execute('get_academic_terms', { activeOnly: true, termId: term._id })).error.code, 'VALIDATION_ERROR');
});

test('slot request cards display verified names and university numbers', async () => {
    const runtime = createOperationsTools({ resolveIdentity: async id => ({ id, actor: 'coordinator' }), getTerm: async () => term,
        listTerms: async () => [term], now: () => new Date('2026-12-07'), pending: async () => [{ studentId: id(7), fullName: 'Test Student', studentNumber: '123', blockingStep: 'ADVISOR_REVIEW_REQUIRED', requests: [{ requestId: id(8), requestType: 'slot_change', status: 'PENDING' }] }] });
    const r = await runtime.tools.find(t => t.name === 'get_pending_slot_change_requests').execute({}, { id: id(1), actor: 'coordinator', conversationId: id(2) });
    assert.equal(r.success, true, JSON.stringify(r));
    assert.deepEqual(r.cards[0].data.students, { total: 1, rows: [{ fullName: 'Test Student', studentNumber: '123', blockingStep: 'ADVISOR_REVIEW_REQUIRED' }] });
    assert.equal(r.cards[0].navigation.target, 'COORDINATOR_SLOT_CHANGE_REQUESTS');
});

test('offerings card shows publication status, and pending work includes per-student blocking step', async () => {
    const admin = fixture('administrator');
    const offerings = await admin.execute('get_course_offerings');
    assert.equal(offerings.cards[1].data.kind,'offerings');
    assert.match(offerings.cards[1].data.rows[0].detail,/Published/);
    const coordinator = fixture('coordinator');
    const work = await coordinator.execute('get_pending_work',{studentId:id(7)});
    assert.equal(work.data.totalRequests,1);
    assert.equal(work.cards[0].data.students.rows[0].blockingStep,'Approval');
    assert.equal(await coordinator.revalidatePermission({ownerId:coordinator.context.id,reference:work.data.provenance.references[0]}),true);
});
