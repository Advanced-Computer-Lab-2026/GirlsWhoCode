import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { User } from '../../models/User.js';
import { Student } from '../../models/Student.js';
import { requireAcademicReader } from '../../middleware/requireAcademicReader.js';
import { validateRequest } from '../../middleware/validateRequest.js';
import { academicHistorySchema, transcriptSchema } from '../../validation/advisingDirectorySchemas.js';
import { attendedYears, registeredCourses } from './academicRecords.js';
import { transcriptPdf } from './transcriptPdf.js';
import { readAcademicHistory } from './readAcademicHistory.js';
import { advisingStudentRouter } from '../../routes/advisingStudentRoutes.js';
import { Course } from '../../models/Course.js';
import { AcademicTerm } from '../../models/AcademicTerm.js';
import { Schedule } from '../../models/Schedule.js';

for (const major of ['CS', 'DMET']) {
    test(`req 54: ${major} remaining courses include MET and prefer major placement without duplicates`, async (t) => {
        const placement = (major, recommendedSemester) => ({ faculty: 'MET', major, recommendedSemester });
        const course = (courseCode, curriculumPlacements) => ({
            courseCode, name: courseCode, creditHours: 4, courseType: 'core',
            offeringSeasons: ['WINTER'], isEnglishRequirement: false,
            prerequisites: [{ courseCode: 'INTRO', name: 'Introduction' }], curriculumPlacements,
        });
        const catalogue = [
            course('CS_ONLY', [placement('CS', 5)]),
            course('DMET_ONLY', [placement('DMET', 5)]),
            course('COMMON', [placement('MET', 2)]),
            // Faculty is deliberately first: array order must not override specificity.
            course('BOTH', [placement('MET', 1), placement(major, 4)]),
            course('COMPLETED_COMMON', [placement('MET', 1)]),
            course('COMPLETED_MAJOR', [placement(major, 3)]),
            course('UNRELATED', [placement('OTHER', 1)]),
        ];
        const records = ['COMPLETED_COMMON', 'COMPLETED_MAJOR'].map((code) => ({
            status: 'completed', grade: 'A', attemptType: 'REGULAR',
            courseId: catalogue.find((entry) => entry.courseCode === code),
            academicTermId: { academicYear: '2025/2026', season: 'WINTER' },
        }));
        const chain = (result) => ({
            select() { return this; }, populate() { return this; }, sort() { return this; },
            lean: async () => result,
        });
        t.mock.method(Student, 'findOne', () => chain({ major, faculty: 'MET', courseRecords: records }));
        t.mock.method(AcademicTerm, 'find', () => chain([]));
        t.mock.method(Course, 'find', (query) => {
            assert.deepEqual(query, { $or: [{ curriculumPlacements: { $elemMatch: { faculty: 'MET', major } } }, { curriculumPlacements: { $elemMatch: { faculty: 'MET', major: 'MET' } } }] });
            // Match documents once, as MongoDB does even when multiple placements match.
            return chain(catalogue.filter((entry) => entry.curriculumPlacements.some(
                (item) => item.faculty === 'MET' && [major, 'MET'].includes(item.major)
            )));
        });
        const history = await readAcademicHistory('111111111111111111111111');
        assert.deepEqual(history.remainingCourses.map((entry) => [entry.courseCode, entry.recommendedSemester]), [
            ['COMMON', 2], ['BOTH', 4], [`${major}_ONLY`, 5],
        ]);
        assert.equal(new Set(history.remainingCourses.map((entry) => entry.courseCode)).size, 3);
        assert.deepEqual(history.remainingCourses[0], {
            courseCode: 'COMMON', name: 'COMMON', creditHours: 4, courseType: 'core',
            recommendedSemester: 2, offeringSeasons: ['WINTER'], isEnglishRequirement: false,
            prerequisites: [{ courseCode: 'INTRO', name: 'Introduction' }],
        });
        assert.deepEqual(history.completedCourses.map((entry) => entry.courseCode), ['COMPLETED_COMMON', 'COMPLETED_MAJOR']);
    });
}

test('academic routes enforce database identity, active membership and self ownership', async (t) => {
    const studentId = '111111111111111111111111';
    let user = { _id: '222222222222222222222222', role: 'STUDENT', accountStatus: 'ACTIVE' };
    let student = { _id: studentId, studentType: 'ADVISING' };
    const query = (get) => ({ select: () => ({ lean: async () => get() }) });
    t.mock.method(User, 'findById', () => query(() => user));
    t.mock.method(Student, 'findOne', () => query(() => student));
    const app = express();
    app.use((req, _res, next) => { req.session = { userId: user?._id, role: 'COORDINATOR' }; next(); });
    app.get('/:studentId', validateRequest(academicHistorySchema), requireAcademicReader, (req, res) => res.json(req.validated.params));
    const server = app.listen(0, '127.0.0.1');
    await new Promise((resolve) => server.once('listening', resolve));
    t.after(() => new Promise((resolve) => server.close(resolve)));
    const read = (id) => fetch(`http://127.0.0.1:${server.address().port}/${id}`);
    assert.equal((await read(studentId)).status, 200);
    assert.deepEqual(await (await read('me')).json(), { studentId });
    assert.equal((await read('333333333333333333333333')).status, 403);
    student.studentType = 'NORMAL';
    assert.equal((await read(studentId)).status, 403);
    user.role = 'ADMINISTRATOR';
    assert.equal((await read(studentId)).status, 403);
    user.role = 'COORDINATOR';
    assert.equal((await read(studentId)).status, 200);
    user.role = 'ADVISOR';
    assert.equal((await read(studentId)).status, 403);
    user.advisorMembership = { isActive: true };
    assert.equal((await read(studentId)).status, 200);
    user.accountStatus = 'INACTIVE';
    assert.equal((await read(studentId)).status, 401);
    user = null;
    assert.equal((await read(studentId)).status, 401);
    assert.equal((await read('bad')).status, 400);
});

test('year options include failed and unattended attempts without duplicates', () => {
    assert.deepEqual(attendedYears([
        { status: 'failed', academicTermId: { academicYear: '2025/2026' } },
        { status: 'unattended', academicTermId: { academicYear: '2024/2025' } },
        { status: 'completed', academicTermId: { academicYear: '2025/2026' } },
    ]), ['2024/2025', '2025/2026']);
    assert.deepEqual(attendedYears(), []);
    for (const academicYear of ['2025/2027', 'bad', ['2025/2026']]) {
        assert.equal(transcriptSchema.safeParse({ body: {}, params: { studentId: 'me' }, query: { academicYear } }).success, false);
    }
});

test('registered courses exclude drafts and other terms, deduplicate offerings and retain zero credits', () => {
    const assignment = { courseOfferingId: { academicTermId: 'term', courseId: { _id: 'course', courseCode: 'CS1', name: 'Course', creditHours: 0 } } };
    assert.deepEqual(registeredCourses({ state: 'DRAFT', courseAssignments: [assignment] }, 'term'), []);
    assert.deepEqual(registeredCourses({ state: 'READY_FOR_STUDENT_REVIEW', courseAssignments: [assignment] }, 'term'), []);
    const result = registeredCourses({ state: 'PROCESSED', courseAssignments: [assignment, assignment] }, 'term');
    assert.equal(result.length, 1);
    assert.equal(result[0].creditHours, 0);
    assert.throws(() => registeredCourses({ state: 'PROCESSED', courseAssignments: [assignment] }, 'other'), { code: 'ACADEMIC_DATA_INCOMPLETE' });
});

test('PDF renderer produces a multipage PDF for a long transcript', async () => {
    const pdf = await transcriptPdf({ fullName: 'Test Student', studentNumber: '01-01234', academicYear: '2025/2026', results: { WINTER: Array.from({ length: 90 }, (_, index) => ({ courseCode: `CS${index}`, name: 'Long course title for pagination verification', grade: 'A', status: 'completed', creditHours: 3 })) } });
    assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
    assert.ok((pdf.toString('latin1').match(/\/Type \/Page\b/g) ?? []).length > 1);
});

test('readAcademicHistory reads current courses from a processed schedule fixture and handles term selection', async (t) => {
    const studentId = '111111111111111111111111';
    const termId = '444444444444444444444444';
    const courseId = '555555555555555555555555';

    const mockStudent = {
        _id: studentId,
        studentNumber: '64-12345',
        studentType: 'ADVISING',
        major: 'CS',
        faculty: 'MET',
        currentSemester: 5,
        gpa: 2.1,
        completedHours: 60,
        academicStanding: 'good_academic_standing',
        userId: { _id: 'user1', fullName: 'Dimyana Student', gucEmail: 'dimyana@student.guc.edu.eg' },
        assignedAdvisorId: { _id: 'advisor1', fullName: 'Dr Advisor', gucEmail: 'advisor@guc.edu.eg' },
        courseRecords: [
            {
                status: 'completed',
                grade: 'A',
                attemptType: 'REGULAR',
                courseId: { _id: courseId, courseCode: 'CSEN102', name: 'Intro CS', creditHours: 4, courseType: 'core' },
                academicTermId: { _id: termId, academicYear: '2025/2026', season: 'WINTER' },
            },
        ],
    };

    const mockTerms = [{ _id: termId, academicYear: '2025/2026', season: 'WINTER' }];

    const mockSchedule = {
        studentId,
        academicTermId: termId,
        scheduleType: 'ADVISING',
        state: 'PROCESSED',
        courseAssignments: [
            {
                courseOfferingId: {
                    academicTermId: termId,
                    courseId: { _id: 'c2', courseCode: 'CSEN202', name: 'Intro Prog', creditHours: 4, courseType: 'core' },
                },
            },
        ],
    };

    const chainable = (result) => ({
        select: () => chainable(result),
        populate: () => chainable(result),
        sort: () => chainable(result),
        lean: async () => result,
    });

    t.mock.method(Student, 'findOne', () => chainable(mockStudent));
    t.mock.method(AcademicTerm, 'find', () => chainable(mockTerms));
    t.mock.method(Schedule, 'findOne', () => chainable(mockSchedule));
    t.mock.method(Course, 'find', () => chainable([]));

    // When termId is provided, current courses are populated from the processed schedule
    const historyWithTerm = await readAcademicHistory(studentId, termId);
    assert.equal(historyWithTerm.studentNumber, '64-12345');
    assert.equal(historyWithTerm.completedCourses.length, 1);
    assert.equal(historyWithTerm.completedCourses[0].courseCode, 'CSEN102');
    assert.equal(historyWithTerm.currentCourses.length, 1);
    assert.equal(historyWithTerm.currentCourses[0].courseCode, 'CSEN202');
    assert.equal(historyWithTerm.currentCourses[0].name, 'Intro Prog');
    assert.equal(historyWithTerm.currentCoursesNote, null);

    mockSchedule.state = 'READY_FOR_STUDENT_REVIEW';
    const coordinatorHistory = await readAcademicHistory(studentId, termId, { includePlannedCourses: true });
    assert.deepEqual(coordinatorHistory.currentCourses, []);
    assert.deepEqual(coordinatorHistory.plannedCourses, historyWithTerm.currentCourses);

    const studentHistory = await readAcademicHistory(studentId, termId);
    assert.deepEqual(studentHistory.currentCourses, []);
    assert.equal(Object.hasOwn(studentHistory, 'plannedCourses'), false);

    // When no termId is provided, current courses is empty and a prompt note is provided
    const historyNoTerm = await readAcademicHistory(studentId, null);
    assert.equal(historyNoTerm.currentCourses.length, 0);
    assert.equal(historyNoTerm.currentCoursesNote, 'Select a term to view registered courses.');
});


test('only a Coordinator can read a Normal Student’s academic history, transcript and PDF', async (t) => {
    const studentId = '111111111111111111111111';
    const termId = '444444444444444444444444';
    const academicYear = '2025/2026';
    const user = { _id: '222222222222222222222222', role: 'COORDINATOR', accountStatus: 'ACTIVE' };
    const course = { _id: '555555555555555555555555', courseCode: 'CSEN102', name: 'Intro CS', creditHours: 4 };
    const term = { _id: termId, academicYear, season: 'WINTER' };
    const student = {
        _id: studentId,
        studentType: 'NORMAL',
        studentNumber: '64-12345',
        userId: { fullName: 'Normal Student' },
        courseRecords: [{ courseId: course, academicTermId: term, attemptType: 'REGULAR', status: 'completed', grade: 'A' }],
    };
    const chain = (result) => ({
        select() { return this; }, populate() { return this; }, sort() { return this; },
        lean: async () => result,
    });
    t.mock.method(User, 'findById', () => chain(user));
    t.mock.method(Student, 'findOne', (filter) => chain(
        filter.userId === user._id || (filter._id === studentId && filter.studentType?.$in?.includes('NORMAL'))
            ? student : null
    ));
    t.mock.method(AcademicTerm, 'find', () => chain([term]));
    t.mock.method(Schedule, 'findOne', (filter) => {
        assert.deepEqual(filter, { studentId, academicTermId: termId, scheduleType: 'STANDARD' });
        return chain({
            state: 'PROCESSED',
            courseAssignments: [{ courseOfferingId: { academicTermId: termId, courseId: course } }],
        });
    });
    const app = express();
    app.use((req, _res, next) => { req.session = { userId: user._id }; next(); });
    app.use(advisingStudentRouter);
    const server = app.listen(0, '127.0.0.1');
    await new Promise((resolve) => server.once('listening', resolve));
    t.after(() => new Promise((resolve) => server.close(resolve)));
    const read = (path) => fetch(`http://127.0.0.1:${server.address().port}/${studentId}/${path}`);
    const historyPath = `academic-history?termId=${termId}`;
    const transcriptPath = `transcript?academicYear=${encodeURIComponent(academicYear)}`;
    const pdfPath = transcriptPath.replace('?', '/pdf?');

    const history = (await (await read(historyPath)).json()).data;
    assert.equal(history.studentType, 'NORMAL');
    assert.equal(history.selectedTermId, termId);
    assert.equal(history.currentCourses[0].courseCode, course.courseCode);
    assert.equal(history.completedCourses[0].grade, 'A');

    const transcript = (await (await read(transcriptPath)).json()).data;
    assert.equal(transcript.results.WINTER[0].grade, 'A');

    const pdf = await read(pdfPath);
    assert.equal(pdf.status, 200);
    assert.match(pdf.headers.get('content-type'), /^application\/pdf/);
    assert.equal(Buffer.from(await pdf.arrayBuffer()).subarray(0, 5).toString(), '%PDF-');

    for (const [role, expectedStatus] of [['ADVISOR', 404], ['ADMINISTRATOR', 403], ['STUDENT', 403]]) {
        user.role = role;
        user.advisorMembership = { isActive: true };
        for (const path of [historyPath, transcriptPath, pdfPath]) {
            assert.equal((await read(path)).status, expectedStatus, `${role} requesting ${path}`);
        }
    }
});

test('lightweight overview avoids curriculum and schedule queries', async (t) => {
    const { readAcademicOverview } = await import('./readAcademicHistory.js');
    const id = '111111111111111111111111';
    const query = { select() { return this; }, populate() { return this; }, lean: async () => ({
        _id: id, studentType: 'ADVISING', studentNumber: '61-1945',
        userId: { fullName: 'Student Example', gucEmail: 'example@student.guc.edu.eg' },
        assignedAdvisorId: null, faculty: 'MET', major: 'CS',
        courseRecords: [{ academicTermId: { academicYear: '2025/2026', season: 'WINTER' } }],
    }) };
    t.mock.method(Student, 'findOne', () => query);
    t.mock.method(Course, 'find', () => { throw new Error('Overview must not scan curriculum'); });
    t.mock.method(Schedule, 'findOne', () => { throw new Error('Overview must not read schedule'); });
    t.mock.method(AcademicTerm, 'find', () => { throw new Error('Overview must not list terms'); });
    const overview = await readAcademicOverview(id);
    assert.equal(overview.studentId, id);
    assert.deepEqual(overview.availableYears, ['2025/2026']);
    assert.equal(overview.remainingCourses, undefined);
});
