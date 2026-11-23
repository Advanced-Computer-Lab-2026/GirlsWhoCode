import test from 'node:test';
import assert from 'node:assert/strict';
import { Student } from '../models/Student.js';
import { Schedule } from '../models/Schedule.js';
import { CourseOffering } from '../models/CourseOffering.js';
import { Course } from '../models/Course.js';
import { getRegisteredCourses } from './studentScheduleService.js';

test('registered-course listing batches reads but preserves course order and totals', async (t) => {
    const studentId = '111111111111111111111111';
    const termId = '222222222222222222222222';
    const firstOffering = '333333333333333333333333';
    const secondOffering = '444444444444444444444444';
    const firstCourse = '555555555555555555555555';
    const secondCourse = '666666666666666666666666';
    t.mock.method(Student, 'findById', async () => ({ studentType: 'ADVISING' }));
    t.mock.method(Schedule, 'findOne', async () => ({
        scheduleType: 'ADVISING', state: 'READY_FOR_STUDENT_REVIEW',
        courseAssignments: [{ courseOfferingId: secondOffering }, { courseOfferingId: firstOffering }],
    }));
    let offeringQueries = 0;
    let courseQueries = 0;
    t.mock.method(CourseOffering, 'find', () => {
        offeringQueries++;
        return { lean: async () => [
            { _id: firstOffering, courseId: firstCourse },
            { _id: secondOffering, courseId: secondCourse },
        ] };
    });
    t.mock.method(Course, 'find', () => {
        courseQueries++;
        return { lean: async () => [
            { _id: firstCourse, courseCode: 'CS1', name: 'First', creditHours: 2 },
            { _id: secondCourse, courseCode: 'CS2', name: 'Second', creditHours: 4 },
        ] };
    });
    const result = await getRegisteredCourses(studentId, termId);
    assert.deepEqual(result.courses.map((course) => course.code), ['CS2', 'CS1']);
    assert.equal(result.totalRegisteredCreditHours, 6);
    assert.equal(offeringQueries, 1);
    assert.equal(courseQueries, 1);
});
