import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDirectoryPipeline } from './query.js';

const context = {
    userCollection: 'users',
    requestCollections: {
        slot_change: 'slotchangerequests',
        extra_hours: 'extrahoursrequests',
        mandatory_course_removal: 'mandatorycourseremovalrequests',
        exit_exam: 'exitexamrequests',
    },
    castId: (id) => ({ objectId: id }),
};
const build = (options = {}) => buildDirectoryPipeline(options, context);

test('directory includes inactive and other advisors students, with stable bounded pagination', () => {
    const pipeline = build();
    assert.deepEqual(pipeline[0], { $match: { studentType: 'ADVISING' } });
    const facet = pipeline.at(-1).$facet;
    assert.deepEqual(facet.data.slice(0, 3), [
        { $sort: { studentNumber: 1, _id: 1 } }, { $skip: 0 }, { $limit: 20 },
    ]);
    assert.deepEqual(facet.count, [{ $count: 'total' }]);
});

test('literal search escapes regex and uses exact university-number matching', () => {
    const search = build({ search: '  a.b+  ' })[3].$match.$or;
    assert.deepEqual(search[0], { studentNumber: 'a.b+' });
    assert.deepEqual(search[1], { 'studentUser.fullName': { $regex: 'a\\.b\\+', $options: 'i' } });
    for (const number of ['01-0123', '01-01234']) {
        assert.equal(build({ search: number })[3].$match.$or[0].studentNumber, number);
    }
});

test('filters combine and advisor IDs are cast for aggregation', () => {
    const advisorId = '0123456789abcdef01234567';
    assert.deepEqual(build({ advisorId, major: 'CS', advisingReason: 'PROBATION', workflowStatus: 'draft' })[0].$match, {
        studentType: 'ADVISING', assignedAdvisorId: { objectId: advisorId },
        major: 'CS', advisingReason: 'PROBATION', workflowStatus: 'draft',
    });
    assert.deepEqual(build({ page: 3, pageSize: 10 }).at(-1).$facet.data[1], { $skip: 20 });
});

test('pendingRequestType adds request lookup and match stages', () => {
    const slotPipeline = build({ pendingRequestType: 'slot_change' });
    assert.equal(slotPipeline[1].$lookup.from, 'slotchangerequests');
    assert.deepEqual(slotPipeline[1].$lookup.pipeline[0], { $match: { status: 'PENDING' } });
    assert.deepEqual(slotPipeline[2], { $match: { '_pendingRequests.0': { $exists: true } } });

    const anyPipeline = build({ pendingRequestType: 'any' });
    assert.equal(anyPipeline[1].$lookup.from, 'slotchangerequests');
    assert.equal(anyPipeline[2].$lookup.from, 'extrahoursrequests');
    assert.equal(anyPipeline[3].$lookup.from, 'mandatorycourseremovalrequests');
    assert.equal(anyPipeline[4].$lookup.from, 'exitexamrequests');
    assert.equal(anyPipeline[5].$match.$or.length, 4);
});

test('unsafe inputs and unsupported pending filters fail explicitly', () => {
    for (const options of [
        { page: 0 }, { page: 1.5 }, { pageSize: 101 }, { pageSize: '20' },
        { search: {} }, { search: 'a'.repeat(201) }, { major: { $ne: null } },
        { advisorId: 'invalid' }, { pendingRequestType: 'unsupported_type' },
    ]) assert.throws(() => build(options));
});

test('both user joins project only allowed fields and preserve absent users', () => {
    const pipeline = build();
    const joins = [pipeline[1], pipeline.at(-1).$facet.data[3]];
    for (const join of joins) {
        assert.deepEqual(join.$lookup.pipeline, [{ $project: {
            _id: 1, fullName: 1, gucEmail: 1, accountStatus: 1,
        } }]);
    }
    assert.equal(pipeline[2].$unwind.preserveNullAndEmptyArrays, true);
    const projection = pipeline.at(-1).$facet.data.at(-1).$project;
    assert.equal(projection.courseRecords, undefined);
    assert.equal(projection.advisorHistory, undefined);
});

test('server-side name sort happens BEFORE pagination across the complete directory', () => {
    const facet = build({ sort: 'name-asc', page: 2, pageSize: 6 }).at(-1).$facet.data;
    assert.deepEqual(facet[0].$addFields, { _sortName: { $toLower: { $ifNull: ['$studentUser.fullName', ''] } } });
    assert.deepEqual(facet[1].$sort, { _sortName: 1, studentNumber: 1, _id: 1 });
    assert.deepEqual(facet[2], { $skip: 6 });
    assert.deepEqual(build({ sort: 'name-desc' }).at(-1).$facet.data[1].$sort, { _sortName: -1, studentNumber: 1, _id: 1 });
    assert.throws(() => build({ sort: 'bad' }), /Invalid directory sort/);
});

test('attention is limited to assigned advisor and explicit advisor-owned blocking steps', () => {
    const advisorId = '0123456789abcdef01234567';
    const pipeline = build({ advisorId, attentionOnly: true });
    assert.equal(pipeline[0].$match.studentType, 'ADVISING');
    assert.deepEqual(pipeline[0].$match.assignedAdvisorId, { objectId: advisorId });
    assert.deepEqual(pipeline[0].$match.blockingStep.$in, [
        'ADVISOR_DRAFT_REQUIRED', 'ADVISOR_REVIEW_REQUIRED', 'ADVISOR_CHANGE_REVIEW_REQUIRED',
    ]);
    assert.deepEqual(pipeline.at(-1).$facet.data[0].$sort, { workflowLastUpdatedAt: 1, studentNumber: 1, _id: 1 });
    assert.throws(() => build({ attentionOnly: true }), /Advisor ID is required/);
});
