import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { validateAssignments } from '../src/services/graduationPlanService.js';

describe('Exit Exam Workflow - Unit & Business Logic Tests (Req 108, Req 109)', () => {
    describe('Req 108: Eligibility Validation for Requesting an Exit Exam', () => {
        function validateExitExamEligibility({ student, course, reason, existingRequests = [] }) {
            const errors = [];

            if (!reason || !reason.trim()) {
                errors.push('A reason explaining why this failed course cannot be placed in upcoming terms is required.');
            }

            if (!student || student.studentType !== 'ADVISING') {
                errors.push('Advising student not found.');
                return { isValid: false, errors };
            }

            if (!course) {
                errors.push('Course not found.');
                return { isValid: false, errors };
            }

            const courseIdStr = String(course._id);
            const courseCodeStr = course.courseCode;

            const isCompleted = (student.courseRecords || []).some((r) => {
                const recId = String(r.courseId?._id || r.courseId);
                const recCode = r.courseId?.courseCode;
                return (recId === courseIdStr || recCode === courseCodeStr) && r.status?.toLowerCase() === 'completed';
            });

            if (isCompleted) {
                errors.push(`Course ${course.courseCode} has already been completed by this student.`);
            }

            const failedRecords = (student.courseRecords || []).filter((r) => {
                const recId = String(r.courseId?._id || r.courseId);
                const recCode = r.courseId?.courseCode;
                const matches = recId === courseIdStr || recCode === courseCodeStr;
                const isFailed = r.status?.toLowerCase() === 'failed' || r.grade === 'F' || r.grade === 'FAIL';
                return matches && isFailed;
            });

            if (failedRecords.length === 0) {
                errors.push(`Student has no record of failing course ${course.courseCode}. Exit exams are reserved for failed courses.`);
            }

            const hasActiveRequest = existingRequests.some((req) => {
                const matchesStudent = String(req.studentId) === String(student._id);
                const matchesCourse = String(req.courseId) === courseIdStr;
                return matchesStudent && matchesCourse && ['PENDING', 'APPROVED'].includes(req.status);
            });

            if (hasActiveRequest) {
                errors.push(`An active or approved exit-exam request already exists for ${course.courseCode}.`);
            }

            return {
                isValid: errors.length === 0,
                errors,
            };
        }

        const mockStudent = {
            _id: 's1',
            studentType: 'ADVISING',
            studentNumber: '64-10008',
            courseRecords: [
                { courseId: { _id: 'c1', courseCode: 'CSEN901' }, status: 'failed', grade: 'F' },
                { courseId: { _id: 'c2', courseCode: 'MATH103' }, status: 'completed', grade: 'A+' },
                { courseId: { _id: 'c3', courseCode: 'CSEN701' }, status: 'in-progress' },
            ],
        };

        const failedCourse = { _id: 'c1', courseCode: 'CSEN901', name: 'Artificial Intelligence' };
        const completedCourse = { _id: 'c2', courseCode: 'MATH103', name: 'Mathematics I' };
        const neverTakenCourse = { _id: 'c4', courseCode: 'DMET901', name: 'Computer Vision' };

        it('allows advisor to request exit exam for an uncompleted failed course with an explanatory reason', () => {
            const result = validateExitExamEligibility({
                student: mockStudent,
                course: failedCourse,
                reason: 'Course is only offered in Winter and student must graduate this Spring.',
            });

            assert.equal(result.isValid, true);
            assert.equal(result.errors.length, 0);
        });

        it('rejects request if explanation reason is missing or empty whitespace', () => {
            const result = validateExitExamEligibility({
                student: mockStudent,
                course: failedCourse,
                reason: '   ',
            });

            assert.equal(result.isValid, false);
            assert.ok(result.errors.some((e) => e.includes('A reason explaining why this failed course cannot be placed')));
        });

        it('rejects request if course has already been completed by the student', () => {
            const result = validateExitExamEligibility({
                student: mockStudent,
                course: completedCourse,
                reason: 'Completed course reason',
            });

            assert.equal(result.isValid, false);
            assert.ok(result.errors.some((e) => e.includes('already been completed')));
        });

        it('rejects request if student never failed the course', () => {
            const result = validateExitExamEligibility({
                student: mockStudent,
                course: neverTakenCourse,
                reason: 'Never taken reason',
            });

            assert.equal(result.isValid, false);
            assert.ok(result.errors.some((e) => e.includes('no record of failing course')));
        });

        it('rejects duplicate request when a pending or approved request already exists for the course', () => {
            const existingRequests = [
                { studentId: 's1', courseId: 'c1', status: 'PENDING' },
            ];

            const result = validateExitExamEligibility({
                student: mockStudent,
                course: failedCourse,
                reason: 'Duplicate request test',
                existingRequests,
            });

            assert.equal(result.isValid, false);
            assert.ok(result.errors.some((e) => e.includes('already exists')));
        });
    });

    describe('Req 109: Coordinator Decision & Response Note', () => {
        function applyCoordinatorDecision({ request, decision, responseNote, coordinatorUserId }) {
            const dec = decision?.toUpperCase();
            if (!['APPROVED', 'REJECTED'].includes(dec)) {
                throw new Error("Decision must be either 'APPROVED' or 'REJECTED'.");
            }

            if (!responseNote || !responseNote.trim()) {
                throw new Error('A response note is required when approving or rejecting an exit-exam request.');
            }

            return {
                ...request,
                status: dec,
                responseNote: responseNote.trim(),
                respondedByUserId: coordinatorUserId,
                respondedAt: new Date(),
            };
        }

        const pendingRequest = {
            _id: 'req-1',
            studentId: 's1',
            courseId: 'c1',
            requestedByAdvisorId: 'advisor-1',
            reason: 'Course not offered in Spring term',
            status: 'PENDING',
            submittedAt: new Date(),
        };

        it('coordinator approves request and records status, response note, and timestamp', () => {
            const updated = applyCoordinatorDecision({
                request: pendingRequest,
                decision: 'APPROVED',
                responseNote: 'Approved. Student may take exit exam during the graduation assessment period.',
                coordinatorUserId: 'coord-1',
            });

            assert.equal(updated.status, 'APPROVED');
            assert.equal(updated.respondedByUserId, 'coord-1');
            assert.ok(updated.responseNote.includes('Approved. Student may take exit exam'));
            assert.ok(updated.respondedAt instanceof Date);
        });

        it('coordinator rejects request and records status and rejection note explaining requirement', () => {
            const updated = applyCoordinatorDecision({
                request: pendingRequest,
                decision: 'REJECTED',
                responseNote: 'Rejected. Course is offered in Summer and must be scheduled in the Summer term.',
                coordinatorUserId: 'coord-1',
            });

            assert.equal(updated.status, 'REJECTED');
            assert.equal(updated.respondedByUserId, 'coord-1');
            assert.ok(updated.responseNote.includes('Rejected. Course is offered in Summer'));
        });

        it('fails decision if response note is empty or whitespace', () => {
            assert.throws(() => {
                applyCoordinatorDecision({
                    request: pendingRequest,
                    decision: 'APPROVED',
                    responseNote: '  ',
                    coordinatorUserId: 'coord-1',
                });
            }, /A response note is required/);
        });

        it('fails decision if decision value is invalid', () => {
            assert.throws(() => {
                applyCoordinatorDecision({
                    request: pendingRequest,
                    decision: 'MAYBE',
                    responseNote: 'Not sure',
                    coordinatorUserId: 'coord-1',
                });
            }, /Decision must be either 'APPROVED' or 'REJECTED'/);
        });
    });

    describe('Req 109 Integration with Graduation Plan Validation (Req 103, 107)', () => {
        const remainingCourses = [
            { _id: 'c1', courseCode: 'CSEN901', name: 'AI', creditHours: 4, offeringSeasons: ['WINTER'], prerequisites: [] },
            { _id: 'c2', courseCode: 'CSEN701', name: 'Embedded', creditHours: 5, offeringSeasons: ['WINTER'], prerequisites: [] },
        ];

        const termsById = new Map([
            ['t1', { _id: 't1', academicYear: '2026/2027', season: 'WINTER', chronoKey: 20261 }],
        ]);

        it('allows approved exit exam to fulfill unassigned failed course in finalized plan', () => {
            const courseAssignments = [
                { courseId: 'c2', fulfillmentType: 'COURSE', targetAcademicTermId: 't1' },
                { courseId: 'c1', fulfillmentType: 'APPROVED_EXIT_EXAM' },
            ];

            const result = validateAssignments({
                remainingCourses,
                courseAssignments,
                termsById,
                allowance: 28,
                completedCodes: new Set(),
                approvedExitExamCourseIds: new Set(['c1']), // c1 is approved!
                isDraft: false,
            });

            assert.equal(result.isValid, true);
            assert.equal(result.errors.length, 0);
        });

        it('allows course with prerequisite fulfilled via approved exit exam to be finalized in plan', () => {
            const coursesWithPrereq = [
                { _id: 'c1', courseCode: 'CSEN501', name: 'DB I', creditHours: 6, offeringSeasons: ['WINTER'], prerequisites: [] },
                { _id: 'c2', courseCode: 'CSEN604', name: 'DB II', creditHours: 4, offeringSeasons: ['SPRING'], prerequisites: [{ _id: 'c1', courseCode: 'CSEN501' }] },
            ];

            const terms = new Map([
                ['t2', { _id: 't2', academicYear: '2026/2027', season: 'SPRING', chronoKey: 20262 }],
            ]);

            const courseAssignments = [
                { courseId: 'c1', fulfillmentType: 'APPROVED_EXIT_EXAM' },
                { courseId: 'c2', fulfillmentType: 'COURSE', targetAcademicTermId: 't2' },
            ];

            const result = validateAssignments({
                remainingCourses: coursesWithPrereq,
                courseAssignments,
                termsById: terms,
                allowance: 24,
                completedCodes: new Set(),
                approvedExitExamCourseIds: new Set(['c1', 'CSEN501']),
                isDraft: false,
            });

            assert.equal(result.isValid, true);
            assert.equal(result.errors.length, 0);
        });

        it('blocks plan finalization if exit exam for course was rejected or unapproved', () => {
            const courseAssignments = [
                { courseId: 'c2', fulfillmentType: 'COURSE', targetAcademicTermId: 't1' },
                { courseId: 'c1', fulfillmentType: 'APPROVED_EXIT_EXAM' },
            ];

            const result = validateAssignments({
                remainingCourses,
                courseAssignments,
                termsById,
                allowance: 28,
                completedCodes: new Set(),
                approvedExitExamCourseIds: new Set(), // NOT approved!
                isDraft: false,
            });

            assert.equal(result.isValid, false);
            assert.ok(result.errors.some((e) => e.includes('requires an approved exit-exam request')));
        });
    });
});
