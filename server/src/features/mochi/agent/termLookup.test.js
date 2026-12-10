import test from 'node:test';
import assert from 'node:assert/strict';
import { createTermLookup } from './termLookup.js';
const id = '507f1f77bcf86cd799439011';
const context = { id, studentId: id, conversationId: id, actor: 'advising_student' };
const term = { _id: id, academicYear: '2026/2027', season: 'WINTER', termStartDate: '2026-09-15', termEndDate: '2027-01-31' };
const create = (terms = [term]) => createTermLookup({ listTerms: async () => terms, getTerm: async () => terms[0], now: () => new Date('2026-12-07') });
test('resolves named term with protected reference for student', async () => {
    const runtime = create(); const result = await runtime.tool.execute({ academicYear: '2026/2027', season: 'WINTER' }, context);
    assert.equal(result.success, true); assert.equal(result.data.term.id, id);
    assert.equal(await runtime.revalidate({ ownerId: id, reference: result.data.provenance.references[0] }), true);
});
test('resolves unique active term', async () => { assert.equal((await create().tool.execute({}, context)).data.term.id, id); });
test('rejects ambiguous or absent terms', async () => { for (const rows of [[], [term, term]]) assert.equal((await create(rows).tool.execute({}, context)).success, false); });
test('rejects partial or invalid academic year and unexpected arguments', async () => { for (const args of [{ season: 'WINTER' }, { academicYear: '2026/2028', season: 'WINTER' }, { studentId: id }]) assert.equal((await create().tool.execute(args, context)).success, false); });
test('requires valid authenticated context', async () => { assert.equal((await create().tool.execute({}, {})).error.code, 'FORBIDDEN'); });
test('rejects changed historical term snapshot', async () => { const result = await create().tool.execute({}, context); assert.equal(await create([{...term, termEndDate: '2027-02-01'}]).revalidate({ ownerId: id, reference: result.data.provenance.references[0] }), false); });

test('coordinator can retrieve actual deadlines and old deadline snapshots are invalidated', async () => {
    const dated = { ...term, advisingDeadline: '2027-01-20', wholeScheduleSwapDeadline: '2027-01-31' };
    const r = await create([dated]).tool.execute({}, {id, conversationId:id, actor:'coordinator'});
    assert.equal(r.data.term.advisingDeadline, '2027-01-20');
    assert.equal(r.data.term.wholeScheduleSwapDeadline, '2027-01-31');
    assert.equal(r.data.term.registrationStartDate, null);
    assert.equal(await create([{...dated, advisingDeadline:'2027-01-21'}]).revalidate({ownerId:id, reference:r.data.provenance.references[0]}), false);
});
