import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAcademicRecords, buildTranscript } from './records.js';

function fixture() {
    return {
        student: { _id: 's1', studentId: '01-01234', major: 'CS', gpa: 0, completedHours: 0, currentSemester: 2, assignedAdvisorId: null,
            courseRecords: [
                { courseId: 'c1', academicTermId: 't1', status: 'FAILED', grade: 'F', attemptType: 'REGULAR' },
                { courseId: 'c1', academicTermId: 't1', status: 'FAILED', grade: null, attemptType: 'FIRST_MAKEUP' },
                { courseId: 'c1', academicTermId: 't1', status: 'COMPLETED', grade: 'C', attemptType: 'SECOND_MAKEUP' },
                { courseId: 'c2', academicTermId: 't2', status: 'UNATTENDED', grade: null, attemptType: 'REGULAR' },
                { courseId: 'c2', academicTermId: 't3', status: 'COMPLETED', grade: 'A', attemptType: 'REGULAR' },
                { courseId: 'c2', academicTermId: 't4', status: 'COMPLETED', grade: 'B', attemptType: 'REGULAR' },
            ] },
        courses: [
            { _id: 'c1', code: 'CS1', name: 'First course', creditHours: 3, prerequisites: [], offeringSeasons: ['WINTER'] },
            { _id: 'c2', code: 'CS2', name: 'Second course', creditHours: 4, prerequisites: ['c1'], offeringSeasons: ['SPRING', 'SUMMER'] },
        ],
        terms: [
            { _id: 't1', academicYear: '2025/2026', season: 'WINTER' },
            { _id: 't2', academicYear: '2025/2026', season: 'SPRING' },
            { _id: 't3', academicYear: '2025/2026', season: 'SUMMER' },
            { _id: 't4', academicYear: '2026/2027', season: 'WINTER' },
        ],
    };
}

test('history preserves supplied summaries and successful attempts without inventing final grades', () => {
    const history = buildAcademicRecords(fixture());
    assert.equal(history.studentNumber, '01-01234');
    assert.equal(history.gpa, 0);
    assert.equal(history.completedHours, 0);
    assert.equal(history.completedCourses.length, 3);
    assert.deepEqual(history.completedCourses.map((course) => course.grade), ['C', 'A', 'B']);
    assert.equal(history.currentCourses, null);
    assert.equal(history.remainingCourses, null);
});

test('transcript retains failed, unattended and both makeup attempts within the selected year', () => {
    const history = buildAcademicRecords(fixture());
    const transcript = buildTranscript(history, '2025/2026');
    assert.equal(transcript.sections.length, 5);
    assert.deepEqual(transcript.sections.slice(0, 3).map((section) => section.attemptType), ['REGULAR', 'FIRST_MAKEUP', 'SECOND_MAKEUP']);
    assert.equal(transcript.sections[1].courses[0].grade, null);
    assert.equal(transcript.sections[3].courses[0].status, 'UNATTENDED');
    assert.equal(transcript.sections.flatMap((section) => section.courses).length, 5);
    assert.equal(buildTranscript(history, '2026/2027').sections[0].courses[0].grade, 'B');
    assert.throws(() => buildTranscript(history, 'unknown'), RangeError);
});

test('explicit current and resolved remaining lists retain course metadata', () => {
    const history = buildAcademicRecords({ ...fixture(), currentCourseIds: ['c1', 'c1'], remainingCourseIds: ['c2'] });
    assert.equal(history.currentCourses.length, 1);
    assert.equal(history.remainingCourses[0].creditHours, 4);
    assert.equal(history.remainingCourses[0].prerequisites[0].courseCode, 'CS1');
    assert.deepEqual(history.remainingCourses[0].offeringSeasons, ['SPRING', 'SUMMER']);
});

test('missing catalogue and term references fail instead of dropping transcript rows', () => {
    assert.throws(() => buildAcademicRecords({ ...fixture(), courses: [] }), /unavailable course/);
    assert.throws(() => buildAcademicRecords({ ...fixture(), terms: [] }), /unresolved term/);
});

test('empty history is distinct from unresolved current/curriculum data', () => {
    const input = fixture();
    input.student.courseRecords = [];
    const history = buildAcademicRecords({ ...input, currentCourseIds: [] });
    assert.deepEqual(history.years, []);
    assert.deepEqual(history.completedCourses, []);
    assert.deepEqual(history.currentCourses, []);
    assert.equal(history.remainingCourses, null);
});

test('canonical MongoDB fields preserve course codes, student number and lowercase completion status', () => {
    const input = fixture();
    input.student.studentNumber = '61-12345';
    input.student.courseRecords[2].status = 'completed';
    input.courses[0].courseCode = 'CSEN501';
    const result = buildAcademicRecords(input);
    assert.equal(result.studentNumber, '61-12345');
    assert.equal(result.completedCourses[0].courseCode, 'CSEN501');
    assert.equal(result.completedCourses.length, 3);
});
