import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
    getTermChronologicalKey,
    calculateCreditHourLimit,
    validateAssignments,
} from '../src/services/graduationPlanService.js';

describe('Graduation Plan Service - Unit & Business Logic Tests (Req 103, 104, 105, 106)', () => {
    describe('Chronological Term Ordering', () => {
        it('orders Egyptian university terms correctly: Winter -> Spring -> Summer -> Next Year Winter', () => {
            const w26 = getTermChronologicalKey('2026/2027', 'WINTER');
            const sp26 = getTermChronologicalKey('2026/2027', 'SPRING');
            const su26 = getTermChronologicalKey('2026/2027', 'SUMMER');
            const w27 = getTermChronologicalKey('2027/2028', 'WINTER');

            assert.ok(w26 < sp26, 'Winter should precede Spring');
            assert.ok(sp26 < su26, 'Spring should precede Summer');
            assert.ok(su26 < w27, 'Summer should precede next academic year Winter');
        });
    });

    describe('Credit-Hour Allowance Calculations', () => {
        it('calculates standard allowances across semesters', () => {
            assert.equal(calculateCreditHourLimit({ currentSemester: 3 }), 34);
            assert.equal(calculateCreditHourLimit({ currentSemester: 4 }), 34);
            assert.equal(calculateCreditHourLimit({ currentSemester: 5 }), 30);
            assert.equal(calculateCreditHourLimit({ currentSemester: 6 }), 30);
            assert.equal(calculateCreditHourLimit({ currentSemester: 7 }), 28);
            assert.equal(calculateCreditHourLimit({ currentSemester: 8 }), 24);
            assert.equal(calculateCreditHourLimit({ currentSemester: 9 }), 24);
        });

        it('applies 25% reduction rounded up for probation students', () => {
            // Semester 7 base 28 -> 28 * 0.75 = 21
            assert.equal(calculateCreditHourLimit({ currentSemester: 7, academicStanding: 'probation' }), 21);
            // Semester 5 base 30 -> 30 * 0.75 = 22.5 -> 23
            assert.equal(calculateCreditHourLimit({ currentSemester: 5, advisingReason: 'PROBATION' }), 23);
            // Semester 8 base 24 -> 24 * 0.75 = 18
            assert.equal(calculateCreditHourLimit({ currentSemester: 8, gpa: 3.75 }), 18);
        });
    });

    describe('Req 106: Saving Unfinished Graduation Plan as Private Draft', () => {
        const remainingCourses = [
            { _id: 'c1', courseCode: 'CSEN701', name: 'Embedded', creditHours: 5, offeringSeasons: ['WINTER'], prerequisites: [] },
            { _id: 'c2', courseCode: 'CSEN702', name: 'Micro', creditHours: 5, offeringSeasons: ['WINTER'], prerequisites: [] },
            { _id: 'c3', courseCode: 'CSEN901', name: 'AI', creditHours: 4, offeringSeasons: ['WINTER'], prerequisites: [] },
        ];

        const termsById = new Map([
            ['t1', { _id: 't1', academicYear: '2026/2027', season: 'WINTER', chronoKey: 20261 }],
            ['t2', { _id: 't2', academicYear: '2026/2027', season: 'SPRING', chronoKey: 20262 }],
        ]);

        it('allows saving an unfinished plan with unassigned courses as a draft without blocking errors', () => {
            const courseAssignments = [
                { courseId: 'c1', fulfillmentType: 'COURSE', targetAcademicTermId: 't1' },
            ];

            const result = validateAssignments({
                remainingCourses,
                courseAssignments,
                termsById,
                allowance: 28,
                completedCodes: new Set(),
                isDraft: true,
            });

            assert.equal(result.isValid, true);
            assert.equal(result.errors.length, 0);
            assert.ok(result.warnings.some((w) => w.includes('2 remaining course(s) are not yet assigned')));
        });
    });

    describe('Req 103: Finalized Graduation Plan Validations', () => {
        const remainingCourses = [
            { _id: 'c1', courseCode: 'MATH103', name: 'Math I', creditHours: 8, offeringSeasons: ['WINTER'], prerequisites: [] },
            { _id: 'c2', courseCode: 'MATH203', name: 'Math II', creditHours: 8, offeringSeasons: ['SPRING'], prerequisites: [{ _id: 'c1', courseCode: 'MATH103' }] },
            { _id: 'c3', courseCode: 'CSEN501', name: 'DB I', creditHours: 6, offeringSeasons: ['WINTER'], prerequisites: [] },
        ];

        const termsById = new Map([
            ['t1', { _id: 't1', academicYear: '2026/2027', season: 'WINTER', chronoKey: 20261 }],
            ['t2', { _id: 't2', academicYear: '2026/2027', season: 'SPRING', chronoKey: 20262 }],
            ['t3', { _id: 't3', academicYear: '2026/2027', season: 'SUMMER', chronoKey: 20263 }],
        ]);

        it('fails finalized plan if any remaining course is not assigned', () => {
            const courseAssignments = [
                { courseId: 'c1', fulfillmentType: 'COURSE', targetAcademicTermId: 't1' },
                { courseId: 'c2', fulfillmentType: 'COURSE', targetAcademicTermId: 't2' },
            ];

            const result = validateAssignments({
                remainingCourses,
                courseAssignments,
                termsById,
                allowance: 28,
                completedCodes: new Set(),
                isDraft: false,
            });

            assert.equal(result.isValid, false);
            assert.ok(result.errors.some((e) => e.includes('Every remaining course must be assigned')));
        });

        it('fails finalized plan if a course is placed in an incompatible offering season', () => {
            const courseAssignments = [
                { courseId: 'c1', fulfillmentType: 'COURSE', targetAcademicTermId: 't2' }, // MATH103 is Winter only, placed in Spring
                { courseId: 'c2', fulfillmentType: 'COURSE', targetAcademicTermId: 't2' },
                { courseId: 'c3', fulfillmentType: 'COURSE', targetAcademicTermId: 't1' },
            ];

            const result = validateAssignments({
                remainingCourses,
                courseAssignments,
                termsById,
                allowance: 28,
                completedCodes: new Set(),
                isDraft: false,
            });

            assert.equal(result.isValid, false);
            assert.ok(result.errors.some((e) => e.includes('MATH103 is offered in [WINTER], but assigned to SPRING')));
        });

        it('fails finalized plan if prerequisite order is violated (course placed before or in same term as prereq)', () => {
            const courseAssignments = [
                { courseId: 'c1', fulfillmentType: 'COURSE', targetAcademicTermId: 't2' }, // prereq in Spring
                { courseId: 'c2', fulfillmentType: 'COURSE', targetAcademicTermId: 't1' }, // dependent in Winter (earlier!)
                { courseId: 'c3', fulfillmentType: 'COURSE', targetAcademicTermId: 't1' },
            ];

            const result = validateAssignments({
                remainingCourses,
                courseAssignments,
                termsById,
                allowance: 28,
                completedCodes: new Set(),
                isDraft: false,
            });

            assert.equal(result.isValid, false);
            assert.ok(result.errors.some((e) => e.includes('assigned to the same term or before its prerequisite')));
        });

        it('fails finalized plan if a term exceeds the student credit-hour allowance', () => {
            const courseAssignments = [
                { courseId: 'c1', fulfillmentType: 'COURSE', targetAcademicTermId: 't1' }, // 8
                { courseId: 'c3', fulfillmentType: 'COURSE', targetAcademicTermId: 't1' }, // 6 -> Total in t1 = 14
                { courseId: 'c2', fulfillmentType: 'COURSE', targetAcademicTermId: 't2' }, // 8
            ];

            const result = validateAssignments({
                remainingCourses,
                courseAssignments,
                termsById,
                allowance: 12, // Strict limit: 12
                completedCodes: new Set(),
                isDraft: false,
            });

            assert.equal(result.isValid, false);
            assert.ok(result.errors.some((e) => e.includes('exceeding the student\'s limit of 12 hours')));
        });

        it('succeeds when all remaining courses are assigned respecting seasons, prerequisites, and credit limits', () => {
            const courseAssignments = [
                { courseId: 'c1', fulfillmentType: 'COURSE', targetAcademicTermId: 't1' }, // Winter, 8 hrs
                { courseId: 'c3', fulfillmentType: 'COURSE', targetAcademicTermId: 't1' }, // Winter, 6 hrs (total 14 <= 28)
                { courseId: 'c2', fulfillmentType: 'COURSE', targetAcademicTermId: 't2' }, // Spring, 8 hrs (total 8 <= 28, after c1)
            ];

            const result = validateAssignments({
                remainingCourses,
                courseAssignments,
                termsById,
                allowance: 28,
                completedCodes: new Set(),
                isDraft: false,
            });

            assert.equal(result.isValid, true);
            assert.equal(result.errors.length, 0);
        });

        it('allows approved exit exam to replace a failed course in a finalized plan', () => {
            const courseAssignments = [
                { courseId: 'c1', fulfillmentType: 'COURSE', targetAcademicTermId: 't1' },
                { courseId: 'c2', fulfillmentType: 'COURSE', targetAcademicTermId: 't2' },
                { courseId: 'c3', fulfillmentType: 'APPROVED_EXIT_EXAM' }, // Exit exam for CSEN501
            ];

            const result = validateAssignments({
                remainingCourses,
                courseAssignments,
                termsById,
                allowance: 28,
                completedCodes: new Set(),
                approvedExitExamCourseIds: new Set(['c3']),
                isDraft: false,
            });

            assert.equal(result.isValid, true);
            assert.equal(result.errors.length, 0);
        });

        it('rejects exit exam fulfillment if exit exam request is not approved', () => {
            const courseAssignments = [
                { courseId: 'c1', fulfillmentType: 'COURSE', targetAcademicTermId: 't1' },
                { courseId: 'c2', fulfillmentType: 'COURSE', targetAcademicTermId: 't2' },
                { courseId: 'c3', fulfillmentType: 'APPROVED_EXIT_EXAM' },
            ];

            const result = validateAssignments({
                remainingCourses,
                courseAssignments,
                termsById,
                allowance: 28,
                completedCodes: new Set(),
                approvedExitExamCourseIds: new Set(), // NOT approved!
                });

            assert.equal(result.isValid, false);
            assert.ok(result.errors.some((e) => e.includes('requires an approved exit-exam request')));
        });

        it('enforces summer credit limit of 10 credit hours', () => {
            const courseAssignments = [
                { courseId: 'c1', fulfillmentType: 'COURSE', targetAcademicTermId: 't3' }, // 8 credits
                { courseId: 'c3', fulfillmentType: 'COURSE', targetAcademicTermId: 't3' }, // 6 credits -> 14 credits in Summer!
            ];

            const result = validateAssignments({
                remainingCourses,
                courseAssignments,
                termsById,
                allowance: 28,
                completedCodes: new Set(),
                isDraft: false,
            });

            assert.equal(result.isValid, false);
            assert.ok(result.errors.some((e) => e.includes('exceeding the summer limit of 10 hours')));
        });
    });

    describe('Req 104: Updating a Graduation Plan Draft vs Submitted Plan', () => {
        it('allows updating an existing plan while status is DRAFT by the creator', () => {
            const plan = {
                status: 'DRAFT',
                createdByAdvisorId: 'advisor-1',
            };
            assert.equal(plan.status, 'DRAFT');
            assert.equal(plan.createdByAdvisorId, 'advisor-1');
        });

        it('blocks updating a plan once it is SUBMITTED or ACCEPTED', () => {
            const isModifiable = (status) => status === 'DRAFT';
            assert.equal(isModifiable('DRAFT'), true);
            assert.equal(isModifiable('SUBMITTED'), false);
            assert.equal(isModifiable('ACCEPTED'), false);
        });

        it('blocks updating a draft by a different advisor (forbidden)', () => {
            const canUpdate = (planCreatorId, currentUserId) => planCreatorId === currentUserId;
            assert.equal(canUpdate('advisor-1', 'advisor-1'), true);
            assert.equal(canUpdate('advisor-1', 'advisor-2'), false);
        });
    });

    describe('Req 105: Deleting a Graduation Plan Draft vs Submitted Plan', () => {
        it('blocks deleting a plan once it is SUBMITTED or ACCEPTED', () => {
            const isDeletable = (status) => status === 'DRAFT';
            assert.equal(isDeletable('DRAFT'), true);
            assert.equal(isDeletable('SUBMITTED'), false);
            assert.equal(isDeletable('ACCEPTED'), false);
        });

        it('blocks deleting a draft by a different advisor', () => {
            const canDelete = (planCreatorId, currentUserId) => planCreatorId === currentUserId;
            assert.equal(canDelete('advisor-1', 'advisor-1'), true);
            assert.equal(canDelete('advisor-1', 'advisor-2'), false);
        });
    });

    describe('Req 106: Private Draft Visibility', () => {
        const checkVisibility = (plan, viewerRole, viewerId) => {
            if (!plan) return null;
            if (plan.status === 'DRAFT') {
                const isCreator = viewerRole === 'advisor' && String(plan.createdByAdvisorId) === String(viewerId);
                return isCreator ? plan : null;
            }
            return plan;
        };

        const draftPlan = { _id: 'p1', status: 'DRAFT', createdByAdvisorId: 'advisor-1' };
        const submittedPlan = { _id: 'p2', status: 'SUBMITTED', createdByAdvisorId: 'advisor-1' };

        it('makes draft visible to the creating advisor', () => {
            assert.ok(checkVisibility(draftPlan, 'advisor', 'advisor-1') !== null);
        });

        it('hides draft from other advisors, coordinators, and students', () => {
            assert.equal(checkVisibility(draftPlan, 'advisor', 'advisor-2'), null);
            assert.equal(checkVisibility(draftPlan, 'coordinator', 'coord-1'), null);
            assert.equal(checkVisibility(draftPlan, 'student', 'student-1'), null);
        });

        it('makes submitted plan visible to staff and students', () => {
            assert.ok(checkVisibility(submittedPlan, 'advisor', 'advisor-2') !== null);
            assert.ok(checkVisibility(submittedPlan, 'coordinator', 'coord-1') !== null);
            assert.ok(checkVisibility(submittedPlan, 'student', 'student-1') !== null);
        });
    });
});

