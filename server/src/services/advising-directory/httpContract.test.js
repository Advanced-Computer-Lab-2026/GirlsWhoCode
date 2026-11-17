import assert from 'node:assert/strict';
import test from 'node:test';
import { advisingReadDenial } from '../../middleware/requireAdvisingReader.js';
import { directoryQuery, directoryDetailsSchema, advisorAttentionSchema } from '../../validation/advisingDirectorySchemas.js';
import { directoryStudent } from './response.js';

test('active Coordinators and Advisors with active membership may read the directory', () => {
    const allowed = { role: 'ADVISOR', accountStatus: 'ACTIVE', advisorMembership: { isActive: true } };
    assert.equal(advisingReadDenial(allowed), null);
    assert.equal(advisingReadDenial(null)[0], 401);
    assert.equal(advisingReadDenial({ ...allowed, accountStatus: 'INACTIVE' })[0], 401);
    assert.equal(advisingReadDenial({ ...allowed, role: 'COORDINATOR', advisorMembership: undefined }), null);
    assert.equal(advisingReadDenial({ ...allowed, role: 'COORDINATOR', accountStatus: 'INACTIVE' })[0], 401);
    for (const role of ['STUDENT', 'ADMINISTRATOR']) assert.equal(advisingReadDenial({ ...allowed, role })[0], 403);
    assert.equal(advisingReadDenial({ ...allowed, advisorMembership: { isActive: false } })[0], 403);
    assert.equal(advisingReadDenial({ ...allowed, advisorMembership: undefined })[0], 403);
});

test('strict directory validation rejects malformed, unsupported and duplicate filters', () => {
    assert.deepEqual(directoryQuery.parse({}), { page: 1, pageSize: 20 });
    assert.equal(directoryQuery.parse({ search: '  01-01234  ' }).search, '01-01234');
    for (const query of [{ page: '0' }, { page: '1.5' }, { pageSize: '101' }, { advisorId: 'bad' }, { search: ['a', 'b'] }, { role: 'ADVISOR' }, { pendingRequestType: 'invalid_type' }, { scheduleStatus: 'DRAFT' }, { advisingReason: 'PROBATION' }]) assert.equal(directoryQuery.safeParse(query).success, false);
    assert.equal(directoryQuery.parse({ sort: 'name-desc' }).sort, 'name-desc');
    assert.equal(directoryQuery.safeParse({ sort: 'wrong' }).success, false);
    assert.deepEqual(advisorAttentionSchema.parse({ body: {}, params: {}, query: {} }).query, { page: 1 });
    assert.equal(advisorAttentionSchema.safeParse({ body: {}, params: {}, query: { advisorId: 'bad' } }).success, false);
    assert.equal(directoryQuery.parse({ scheduleStatus: 'draft', advisingReason: 'probation', pendingRequestType: 'slot_change' }).pendingRequestType, 'slot_change');
    assert.equal(directoryDetailsSchema.safeParse({ body: {}, query: {}, params: { studentId: '01-01234' } }).success, false);
});

test('response exposes only approved fields and preserves unavailable joins', () => {
    const output = directoryStudent({ _id: 'abc', studentNumber: '01-01234', studentUser: { fullName: 'Test', gucEmail: 'test@example.org', accountStatus: 'INACTIVE', passwordHash: 'secret' }, advisingReason: 'PROBATION', workflowStatus: 'draft', workflowLastUpdatedAt: new Date('2026-10-05T10:00:00Z'), privateNotes: 'secret' });
    assert.equal(output.studentNumber, '01-01234');
    assert.equal(output.userId, null);
    assert.equal(output.accountStatus, 'inactive');
    assert.equal(output.advisingReason, 'probation');
    assert.equal(output.workflowUpdatedAt, '2026-10-05T10:00:00.000Z');
    assert.equal(JSON.stringify(output).includes('secret'), false);
    assert.equal(output.assignedAdvisorId, null);
    assert.equal(directoryStudent({ _id: 'abc', assignedAdvisorId: 'def' }).assignedAdvisorId, 'def');
    assert.equal(directoryStudent({ _id: 'abc' }).fullName, null);
    assert.equal(directoryStudent({ _id: 'student1', studentUser: { _id: 'user1', accountStatus: 'ACTIVE' } }).userId, 'user1');
});
