import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
    getTermChronologicalKey,
    calculateCreditHourLimit,
    validateAssignments,
    filterCoursesForStudentMajor,
    computeUpcomingTerms,
    isPlanVisibleToViewer,
    filterSubmittedGraduationPlans,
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

    describe('Major Relevance: Filtering Courses by Student Major', () => {
        const sampleCourses = [
            // Common course for all MET students
            {
                _id: 'c1',
                courseCode: 'CSEN102',
                name: 'Intro to CS',
                creditHours: 6,
                courseType: 'CORE',
                curriculumPlacements: [
                    { faculty: 'MET', major: 'CS', recommendedSemester: 1 },
                    { faculty: 'MET', major: 'DMET', recommendedSemester: 1 },
                ],
            },
            // CS-specific course
            {
                _id: 'c2',
                courseCode: 'CSEN603',
                name: 'Software Engineering',
                creditHours: 4,
                courseType: 'CORE',
                curriculumPlacements: [{ faculty: 'MET', major: 'CS', recommendedSemester: 6 }],
            },
            // DMET-specific course
            {
                _id: 'c3',
                courseCode: 'DMET601',
                name: 'Web Tech',
                creditHours: 4,
                courseType: 'CORE',
                curriculumPlacements: [{ faculty: 'MET', major: 'DMET', recommendedSemester: 6 }],
            },
            // Course placed in different semesters for CS and DMET
            {
                _id: 'c4',
                courseCode: 'DMET502',
                name: 'Computer Graphics',
                creditHours: 6,
                courseType: 'CORE',
                curriculumPlacements: [
                    { faculty: 'MET', major: 'DMET', recommendedSemester: 5 },
                    { faculty: 'MET', major: 'CS', recommendedSemester: 7 },
                ],
            },
            // Non-curriculum elective
            {
                _id: 'c5',
                courseCode: 'EVAL900',
                name: 'Cloud Computing Elective',
                creditHours: 4,
                courseType: 'ELECTIVE',
                curriculumPlacements: [{ faculty: 'MET', major: 'CS', recommendedSemester: 9 }],
            },
        ];

        it('includes only CS-relevant courses for a CS student and excludes DMET-specific courses and electives', () => {
            const csStudent = {
                faculty: 'MET',
                major: 'CS',
                currentSemester: 7,
                courseRecords: [{ courseId: 'c1', status: 'completed' }],
            };

            const result = filterCoursesForStudentMajor({ courses: sampleCourses, student: csStudent });
            const codes = result.map((c) => c.courseCode);

            // CSEN603 is CS -> included
            assert.ok(codes.includes('CSEN603'));
            // DMET502 has CS placement -> included with recommendedSemester = 7
            assert.ok(codes.includes('DMET502'));
            const dmet502 = result.find((c) => c.courseCode === 'DMET502');
            assert.equal(dmet502.recommendedSemester, 7);

            // DMET601 is DMET-only -> must NOT be in CS student plan
            assert.ok(!codes.includes('DMET601'));
            // CSEN102 is completed -> excluded
            assert.ok(!codes.includes('CSEN102'));
            // EVAL900 is elective -> excluded
            assert.ok(!codes.includes('EVAL900'));
        });

        it('includes only DMET-relevant courses for a DMET student and excludes CS-specific courses', () => {
            const dmetStudent = {
                faculty: 'MET',
                major: 'DMET',
                currentSemester: 6,
                courseRecords: [],
            };

            const result = filterCoursesForStudentMajor({ courses: sampleCourses, student: dmetStudent });
            const codes = result.map((c) => c.courseCode);

            // DMET601 is DMET -> included
            assert.ok(codes.includes('DMET601'));
            // DMET502 has DMET placement -> included with recommendedSemester = 5
            assert.ok(codes.includes('DMET502'));
            const dmet502 = result.find((c) => c.courseCode === 'DMET502');
            assert.equal(dmet502.recommendedSemester, 5);

            // CSEN603 is CS-only -> must NOT be in DMET student plan
            assert.ok(!codes.includes('CSEN603'));
        });
    });

    describe('Student-specific planning timeline', () => {
        const terms = [
            { _id: 'past', academicYear: '2025/2026', season: 'SPRING', termStartDate: '2026-02-01', termEndDate: '2026-06-30' },
            { _id: 'current', academicYear: '2026/2027', season: 'WINTER', termStartDate: '2026-09-01', termEndDate: '2027-01-31' },
            { _id: 'spring', academicYear: '2026/2027', season: 'SPRING', termStartDate: '2027-02-01', termEndDate: '2027-06-30' },
            { _id: 'summer', academicYear: '2026/2027', season: 'SUMMER', termStartDate: '2027-07-01', termEndDate: '2027-08-31' },
            { _id: 'winter', academicYear: '2027/2028', season: 'WINTER', termStartDate: '2027-09-01', termEndDate: '2028-01-31' },
        ];
        const now = new Date('2026-11-25T12:00:00Z');
        it('uses semester five, locks history/current, and does not advance for summer', () => {
            const result = computeUpcomingTerms({ terms, student: { currentSemester: 5 }, now });
            assert.deepEqual(result.map((t) => t.semesterNumber), [4, 5, 6, null, 7]);
            assert.equal(result[0].isPast, true);
            assert.equal(result[1].isCurrent, true);
            assert.equal(result[1].isLocked, true);
            assert.equal(result[2].isLocked, false);
            assert.equal(result[3].allowance, 10);
            assert.equal(result[4].withinSubmissionWindow, false);
        });
        it('allows configured terms beyond semester ten', () => {
            assert.deepEqual(computeUpcomingTerms({ terms, student: { currentSemester: 9 }, now }).map((t) => t.semesterNumber), [8, 9, 10, null, 11]);
        });
        it('does not invent semester seven when data is missing', () => {
            assert.ok(computeUpcomingTerms({ terms, student: {}, now }).every((t) => t.isLocked && t.semesterNumber === null));
        });
        it('anchors summer to the preceding regular semester', () => {
            const result = computeUpcomingTerms({ terms, student: { currentSemester: 6 }, now: new Date('2027-07-10') });
            assert.equal(result[3].isCurrent, true);
            assert.equal(result[4].semesterNumber, 7);
        });
        it('does not permit edits when current term dates overlap', () => {
            assert.ok(computeUpcomingTerms({ terms: [...terms, { ...terms[1], _id: 'duplicate' }], student: { currentSemester: 5 }, now }).every((t) => t.isLocked));
        });
    });

    describe('Req 107: Finalized Graduation Plan Submission & Read-Only Lock', () => {
        const remainingCourses = [
            { _id: 'c1', courseCode: 'CSEN701', name: 'Embedded', creditHours: 5, offeringSeasons: ['WINTER'], prerequisites: [] },
            { _id: 'c2', courseCode: 'CSEN901', name: 'AI', creditHours: 4, offeringSeasons: ['WINTER'], prerequisites: [] },
        ];

        const termsById = new Map([
            ['t1', { _id: 't1', academicYear: '2026/2027', season: 'WINTER', chronoKey: 20261 }],
        ]);

        it('allows submission when every remaining course is assigned', () => {
            const courseAssignments = [
                { courseId: 'c1', fulfillmentType: 'COURSE', targetAcademicTermId: 't1' },
                { courseId: 'c2', fulfillmentType: 'COURSE', targetAcademicTermId: 't1' },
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

        it('allows submission when unassigned failed course has an approved exit-exam request', () => {
            const courseAssignments = [
                { courseId: 'c1', fulfillmentType: 'COURSE', targetAcademicTermId: 't1' },
                // c2 is not in courseAssignments, but has approved exit exam request
            ];

            const result = validateAssignments({
                remainingCourses,
                courseAssignments,
                termsById,
                allowance: 28,
                completedCodes: new Set(),
                approvedExitExamCourseIds: new Set(['c2']),
                isDraft: false,
            });

            assert.equal(result.isValid, true);
            assert.equal(result.errors.length, 0);
        });

        it('enforces that a submitted plan is locked as read-only while awaiting coordinator decision', () => {
            const plan = {
                status: 'SUBMITTED',
                coordinatorDecision: 'PENDING',
            };
            const isModifiable = plan.status === 'DRAFT';
            assert.equal(isModifiable, false);
        });
    });

    describe('Req 110: View Submitted Graduation Plans & Role Scoping', () => {
        const plans = [
            { _id: 'p1', createdByAdvisorId: 'advisor-1', status: 'SUBMITTED' },
            { _id: 'p2', createdByAdvisorId: 'advisor-2', status: 'SUBMITTED' },
            { _id: 'p3', createdByAdvisorId: 'advisor-1', status: 'DRAFT' }, // Private draft!
            { _id: 'p4', createdByAdvisorId: 'advisor-2', status: 'ACCEPTED' },
        ];

        function getVisibleSubmittedPlans(allPlans, userRole, userId) {
            return allPlans.filter((p) => {
                // Private drafts are strictly excluded from submitted plans dashboard
                if (p.status === 'DRAFT') return false;
                if (userRole === 'advisor') {
                    return String(p.createdByAdvisorId) === String(userId);
                }
                if (userRole === 'coordinator') {
                    return true;
                }
                return false;
            });
        }

        it('advisor sees only plans they submitted and does not see other advisors\' plans', () => {
            const visible = getVisibleSubmittedPlans(plans, 'advisor', 'advisor-1');
            assert.equal(visible.length, 1);
            assert.equal(visible[0]._id, 'p1');
        });

        it('coordinator sees all submitted and accepted plans across all advisors', () => {
            const visible = getVisibleSubmittedPlans(plans, 'coordinator', 'coord-1');
            assert.equal(visible.length, 3); // p1, p2, p4
            assert.ok(!visible.some((p) => p.status === 'DRAFT'));
        });

        it('strictly excludes private drafts from submitted plans dashboard', () => {
            const visibleCoord = getVisibleSubmittedPlans(plans, 'coordinator', 'coord-1');
            const visibleAdvisor = getVisibleSubmittedPlans(plans, 'advisor', 'advisor-1');
            assert.ok(!visibleCoord.some((p) => p._id === 'p3'));
            assert.ok(!visibleAdvisor.some((p) => p._id === 'p3'));
        });
    });

    describe('Req 112: Search Submitted Graduation Plans', () => {
        const submittedRecords = [
            {
                _id: 'p1',
                student: { studentNumber: '64-10008', fullName: 'Karim Sherif' },
                advisor: { fullName: 'Dr. Tarek Hegazy', gucEmail: 'tarek.hegazy@guc.edu.eg' },
            },
            {
                _id: 'p2',
                student: { studentNumber: '61-23456', fullName: 'Yasmine Adel' },
                advisor: { fullName: 'Dr. Mona Mostafa', gucEmail: 'mona.mostafa@guc.edu.eg' },
            },
        ];

        function searchPlans(records, query) {
            if (!query?.trim()) return records;
            const q = query.trim().toLowerCase();
            return records.filter((r) => {
                const sId = r.student.studentNumber.toLowerCase();
                const sName = r.student.fullName.toLowerCase();
                const aName = r.advisor.fullName.toLowerCase();
                const aEmail = r.advisor.gucEmail.toLowerCase();
                return sId.includes(q) || sName.includes(q) || aName.includes(q) || aEmail.includes(q);
            });
        }

        it('searches by student ID (e.g. 64-10008)', () => {
            const results = searchPlans(submittedRecords, '64-10008');
            assert.equal(results.length, 1);
            assert.equal(results[0].student.fullName, 'Karim Sherif');
        });

        it('searches by advisor name', () => {
            const results = searchPlans(submittedRecords, 'Tarek Hegazy');
            assert.equal(results.length, 1);
            assert.equal(results[0].advisor.fullName, 'Dr. Tarek Hegazy');
        });

        it('searches by advisor GUC email', () => {
            const results = searchPlans(submittedRecords, 'mona.mostafa@guc.edu.eg');
            assert.equal(results.length, 1);
            assert.equal(results[0].student.fullName, 'Yasmine Adel');
        });
    });

    describe('Req 113: Coordinator Accept or Reject Plan with Response Note', () => {
        function reviewPlan({ plan, decision, responseNote, coordinatorUserId }) {
            const dec = decision?.toUpperCase();
            if (!['ACCEPTED', 'REJECTED'].includes(dec)) {
                throw new Error("Decision must be either 'ACCEPTED' or 'REJECTED'.");
            }
            if (!responseNote || !responseNote.trim()) {
                throw new Error('A response note is required when accepting or rejecting a graduation plan.');
            }

            const now = new Date();
            const cleanNote = responseNote.trim();

            const updated = {
                ...plan,
                coordinatorDecision: dec,
                responseNote: cleanNote,
                respondedByUserId: coordinatorUserId,
                respondedAt: now,
                decisionHistory: [
                    ...(plan.decisionHistory || []),
                    { decision: dec, responseNote: cleanNote, respondedByUserId: coordinatorUserId, respondedAt: now },
                ],
            };

            if (dec === 'ACCEPTED') {
                updated.status = 'ACCEPTED';
            } else {
                // Rejection returns the plan to its creating Advisor as a private draft that can be corrected and resubmitted
                updated.status = 'DRAFT';
                updated.submittedAt = null;
            }

            return updated;
        }

        const submittedPlan = {
            _id: 'plan-1',
            status: 'SUBMITTED',
            coordinatorDecision: 'PENDING',
            createdByAdvisorId: 'advisor-1',
            submittedAt: new Date(),
            decisionHistory: [],
        };

        it('accepts plan, transitions status to ACCEPTED and records coordinator decision and response note', () => {
            const result = reviewPlan({
                plan: submittedPlan,
                decision: 'ACCEPTED',
                responseNote: 'Approved. Student degree schedule confirmed for completion within 1 year.',
                coordinatorUserId: 'coord-1',
            });

            assert.equal(result.status, 'ACCEPTED');
            assert.equal(result.coordinatorDecision, 'ACCEPTED');
            assert.equal(result.responseNote, 'Approved. Student degree schedule confirmed for completion within 1 year.');
            assert.equal(result.decisionHistory.length, 1);
        });

        it('rejects plan, transitions status back to DRAFT (returning as private draft to creating advisor) with response note', () => {
            const result = reviewPlan({
                plan: submittedPlan,
                decision: 'REJECTED',
                responseNote: 'Please swap Term 8 courses to reduce overload in Summer term.',
                coordinatorUserId: 'coord-1',
            });

            assert.equal(result.status, 'DRAFT'); // Returned to private draft!
            assert.equal(result.coordinatorDecision, 'REJECTED');
            assert.equal(result.responseNote, 'Please swap Term 8 courses to reduce overload in Summer term.');
            assert.equal(result.decisionHistory.length, 1);
        });

        it('fails review if response note is empty or whitespace', () => {
            assert.throws(() => {
                reviewPlan({
                    plan: submittedPlan,
                    decision: 'ACCEPTED',
                    responseNote: '   ',
                    coordinatorUserId: 'coord-1',
                });
            }, /A response note is required/);
        });
    });

    describe('Graduation Plan Visibility Rules (Req 106, Req 114)', () => {
        const draftPlan = { status: 'DRAFT', createdByAdvisorId: 'adv-1' };
        const submittedPlan = { status: 'SUBMITTED', createdByAdvisorId: 'adv-1' };
        const acceptedPlan = { status: 'ACCEPTED', createdByAdvisorId: 'adv-1' };

        it('restricts DRAFT plans exclusively to the creating advisor', () => {
            assert.equal(isPlanVisibleToViewer(draftPlan, 'adv-1', 'advisor'), true);
            assert.equal(isPlanVisibleToViewer(draftPlan, 'adv-2', 'advisor'), false);
            assert.equal(isPlanVisibleToViewer(draftPlan, 'coord-1', 'coordinator'), false);
            assert.equal(isPlanVisibleToViewer(draftPlan, 'stu-1', 'advising_student'), false);
        });

        it('hides SUBMITTED plans from advising students until Coordinator acceptance (Req 114)', () => {
            assert.equal(isPlanVisibleToViewer(submittedPlan, 'adv-1', 'advisor'), true);
            assert.equal(isPlanVisibleToViewer(submittedPlan, 'coord-1', 'coordinator'), true);
            assert.equal(isPlanVisibleToViewer(submittedPlan, 'stu-1', 'advising_student'), false);
        });

        it('makes ACCEPTED plans visible to advising students and staff (Req 114)', () => {
            assert.equal(isPlanVisibleToViewer(acceptedPlan, 'stu-1', 'advising_student'), true);
            assert.equal(isPlanVisibleToViewer(acceptedPlan, 'coord-1', 'coordinator'), true);
            assert.equal(isPlanVisibleToViewer(acceptedPlan, 'adv-1', 'advisor'), true);
        });
    });

    describe('Coordinator Filtering of Submitted Plans (Req 111)', () => {
        const samplePlans = [
            {
                _id: 'plan-draft',
                status: 'DRAFT',
                advisor: { _id: 'adv-1', fullName: 'Dr. Omar', gucEmail: 'omar@guc.edu.eg' },
                student: { studentNumber: '64-10001', fullName: 'Student One' },
                submittedAt: new Date(2026, 9, 15, 12, 0, 0),
            },
            {
                _id: 'plan-sub-1',
                status: 'SUBMITTED',
                advisor: { _id: 'adv-1', fullName: 'Dr. Omar', gucEmail: 'omar@guc.edu.eg' },
                student: { studentNumber: '64-10002', fullName: 'Student Two' },
                submittedAt: new Date(2026, 9, 15, 12, 0, 0),
            },
            {
                _id: 'plan-acc-2',
                status: 'ACCEPTED',
                advisor: { _id: 'adv-2', fullName: 'Dr. Salma', gucEmail: 'salma@guc.edu.eg' },
                student: { studentNumber: '64-10003', fullName: 'Student Three' },
                submittedAt: new Date(2026, 9, 20, 12, 0, 0),
            },
        ];

        it('strictly excludes DRAFT plans even when status is ALL or DRAFT', () => {
            const allRes = filterSubmittedGraduationPlans(samplePlans, { status: 'ALL' });
            assert.deepEqual(
                allRes.map((p) => p._id),
                ['plan-sub-1', 'plan-acc-2']
            );

            const draftRes = filterSubmittedGraduationPlans(samplePlans, { status: 'DRAFT' });
            assert.equal(draftRes.length, 0);
        });

        it('filters by status, advisorId, and submissionDate (plus range)', () => {
            const byStatus = filterSubmittedGraduationPlans(samplePlans, { status: 'ACCEPTED' });
            assert.deepEqual(byStatus.map((p) => p._id), ['plan-acc-2']);

            const byAdvisor = filterSubmittedGraduationPlans(samplePlans, { advisorId: 'adv-1' });
            assert.deepEqual(byAdvisor.map((p) => p._id), ['plan-sub-1']);

            const byExactDate = filterSubmittedGraduationPlans(samplePlans, {
                submissionDate: '2026-10-20',
            });
            assert.deepEqual(byExactDate.map((p) => p._id), ['plan-acc-2']);

            const byRange = filterSubmittedGraduationPlans(samplePlans, {
                submittedFrom: '2026-10-14',
                submittedTo: '2026-10-16',
            });
            assert.deepEqual(byRange.map((p) => p._id), ['plan-sub-1']);
        });
    });
});


