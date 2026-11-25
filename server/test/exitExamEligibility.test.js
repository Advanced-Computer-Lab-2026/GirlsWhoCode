import { test } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { Student } from '../src/models/Student.js';
import { Course } from '../src/models/Course.js';
import { ExitExamRequest } from '../src/models/ExitExamRequest.js';
import { getExitExamEligibility, assertExitExamEligibility } from '../src/services/exitExamEligibility.js';
import { createExitExamRequest, reviewExitExamRequest } from '../src/services/exitExamService.js';

const failed = (id) => ({ courseId: { _id: id, courseCode: id.toUpperCase() }, status: 'failed', grade: 'F' });
const student = (records) => ({ _id: 'student', studentType: 'ADVISING', courseRecords: records });
const chain = (value) => ({ populate() { return this; }, session() { return this; }, lean: async () => value });

test('three distinct failed courses make every exit-exam option ineligible', () => {
    const s = student(['c1', 'c2', 'c3'].map(failed));
    assert.equal(getExitExamEligibility(s).remainingFailedCourseCount, 3);
    for (const id of ['c1', 'c2', 'c3']) assert.throws(() => assertExitExamEligibility(s, id), { code: 'EXIT_EXAM_NOT_ELIGIBLE' });
});
test('repeated failed attempts count as one course; other unfailed courses do not prevent eligibility', () => {
    const s = student([failed('c1'), failed('c1'), { courseId: 'c2', status: 'unattended' }]);
    assert.equal(getExitExamEligibility(s).remainingFailedCourseCount, 1);
    assert.equal(assertExitExamEligibility(s, 'c1').canRequest, true);
    assert.throws(() => assertExitExamEligibility(s, 'c2'), { code: 'EXIT_EXAM_NOT_ELIGIBLE' });
});
test('later completion removes previous failures from the remaining count', () => {
    const s = student([failed('c1'), failed('c2'), { ...failed('c2'), status: 'completed', grade: 'B' }]);
    assert.equal(assertExitExamEligibility(s, 'c1').canRequest, true);
    assert.throws(() => assertExitExamEligibility(s, 'c2'), { code: 'EXIT_EXAM_NOT_ELIGIBLE' });
    assert.equal(getExitExamEligibility(student([])).canRequest, false);
    assert.equal(getExitExamEligibility({ ...s, studentType: 'NORMAL' }).canRequest, false);
});
test('request service rejects multiple failures before creating any request', async (t) => {
    const s = student(['c1', 'c2', 'c3'].map(failed));
    t.mock.method(mongoose.connection, 'transaction', async (fn) => fn({}));
    t.mock.method(Student, 'findOne', () => chain(s));
    t.mock.method(Course, 'findById', () => chain({ _id: 'c1', courseCode: 'C1' }));
    const create = t.mock.method(ExitExamRequest, 'create', () => { throw new Error('Unexpected write'); });
    await assert.rejects(createExitExamRequest({ studentId: 'student', advisorUserId: 'advisor', courseId: 'c1', reason: 'No available term before graduation.' }), { status: 400, code: 'EXIT_EXAM_NOT_ELIGIBLE' });
    assert.equal(create.mock.callCount(), 0);
});
test('approval service rechecks existing pending requests before recording approval', async (t) => {
    t.mock.method(mongoose.connection, 'transaction', async (fn) => fn({}));
    t.mock.method(ExitExamRequest, 'findById', () => ({ session: async () => ({ _id: 'request', studentId: 'student', courseId: 'c1', status: 'PENDING' }) }));
    t.mock.method(Student, 'findOne', () => chain(student(['c1', 'c2', 'c3'].map(failed))));
    const update = t.mock.method(ExitExamRequest, 'updateOne', () => { throw new Error('Unexpected write'); });
    await assert.rejects(reviewExitExamRequest({ requestId: 'request', coordinatorUserId: 'coordinator', decision: 'APPROVED', responseNote: 'Reviewed.' }), { status: 400, code: 'EXIT_EXAM_NOT_ELIGIBLE' });
    assert.equal(update.mock.callCount(), 0);
});
