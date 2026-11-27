import { notifyStudentEvent } from './workflowNotificationService.js';
import mongoose from 'mongoose';
import { GraduationPlan } from '../models/graduationPlan.js';
import { Student } from '../models/Student.js';
import { Course } from '../models/Course.js';
import { AcademicTerm } from '../models/AcademicTerm.js';
import { ExitExamRequest } from '../models/ExitExamRequest.js';
import { User } from '../models/User.js';
import { Schedule } from '../models/Schedule.js';
import { getExitExamEligibility } from './exitExamEligibility.js';
import { buildPlanningTerms, validatePlanTermChanges, validatePlanCompletionWindow } from './graduationPlanTermRules.js';
import { notifyGraduationPlanSubmitted } from './coordinatorNotificationService.js';

/**
 * Converts an academic year (e.g. "2026/2027") and season ("WINTER", "SPRING", "SUMMER")
 * into a chronological integer score for sequence comparisons.
 * Egyptian university academic year sequence: WINTER (term 1) -> SPRING (term 2) -> SUMMER (term 3).
 */
export function getTermChronologicalKey(academicYear, season) {
    const startYear = parseInt(String(academicYear).slice(0, 4), 10);
    const seasonIndex = season === 'WINTER' ? 1 : season === 'SPRING' ? 2 : 3;
    return startYear * 10 + seasonIndex;
}

/**
 * Calculates credit hour allowance for an advising student per semester.
 * Standard allowances:
 * - Semesters 3-4: 34 hours
 * - Semesters 5-6: 30 hours
 * - Semester 7: 28 hours
 * - Semester 8+: 24 hours
 * Probation (GPA >= 3.70 on GUC scale or probation status): 25% less hours (decimals rounded up).
 */
export function calculateCreditHourLimit(student, term = null) {
    if (term && term.season === 'SUMMER') {
        return 10;
    }

    const semester = term?.semesterNumber ?? (Number(student?.currentSemester) || 1);
    let base = 34;
    if (semester >= 8) base = 24;
    else if (semester >= 7) base = 28;
    else if (semester >= 5) base = 30;
    else base = 34;

    const isProbation =
        student?.academicStanding === 'probation' ||
        student?.advisingReason === 'PROBATION' ||
        (typeof student?.gpa === 'number' && student.gpa >= 3.7);

    if (isProbation) {
        return Math.ceil(base * 0.75);
    }
    return base;
}

/**
 * Retrieves the remaining uncompleted catalogue courses for a student.
 */
/**
 * Filters and formats catalogue courses relevant to a student's specific faculty and major.
 * Excludes completed courses, other majors' courses, disposable evaluation artifacts, and non-curriculum electives.
 */
export function filterCoursesForStudentMajor({ courses = [], student }) {
    const completedCodes = new Set(
        (student?.courseRecords || [])
            .filter((r) => r.status?.toLowerCase() === 'completed' && r.courseId)
            .map((r) => (r.courseId.courseCode || r.courseId).toString())
    );

    const completedIds = new Set(
        (student?.courseRecords || [])
            .filter((r) => r.status?.toLowerCase() === 'completed' && r.courseId)
            .map((r) => (r.courseId._id || r.courseId).toString())
    );

    const failedCodes = new Set(
        (student?.courseRecords || [])
            .filter((r) => (r.status?.toLowerCase() === 'failed' || r.grade === 'F' || r.grade === 'FAIL') && r.courseId)
            .map((r) => (r.courseId.courseCode || r.courseId).toString())
    );

    const failedIds = new Set(
        (student?.courseRecords || [])
            .filter((r) => (r.status?.toLowerCase() === 'failed' || r.grade === 'F' || r.grade === 'FAIL') && r.courseId)
            .map((r) => (r.courseId._id || r.courseId).toString())
    );

    const faculty = student?.faculty?.trim();
    const major = student?.major?.trim();

    if (!faculty) return [];

    return courses
        .filter((c) => {
            // Must not be an elective (specific degree requirements in curriculum are CORE and HUMA)
            if (c.courseType === 'ELECTIVE') {
                return false;
            }
            // Must not be already completed
            if (completedCodes.has(c.courseCode) || completedIds.has(String(c._id))) {
                return false;
            }
            // Must not be disposable evaluation artifact
            if (c.courseCode?.startsWith('EVAL')) {
                return false;
            }
            // Must have a valid placement for student's faculty & major (or faculty common)
            const hasPlacement = c.curriculumPlacements?.some(
                (p) => p.faculty === faculty && (p.major === major || p.major === faculty)
            );
            return Boolean(hasPlacement);
        })
        .map((c) => {
            const placement =
                c.curriculumPlacements.find((p) => p.faculty === faculty && p.major === major) ||
                c.curriculumPlacements.find((p) => p.faculty === faculty && p.major === faculty);

            return {
                _id: String(c._id),
                courseCode: c.courseCode,
                name: c.name,
                creditHours: c.creditHours,
                courseType: c.courseType,
                isFailed: failedCodes.has(c.courseCode) || failedIds.has(String(c._id)),
                recommendedSemester: placement?.recommendedSemester ?? null,
                offeringSeasons: c.offeringSeasons || [],
                prerequisites: (c.prerequisites || []).map((p) => ({
                    _id: String(p._id),
                    courseCode: p.courseCode,
                    name: p.name,
                })),
            };
        })
        .sort(
            (a, b) =>
                (a.recommendedSemester ?? 99) - (b.recommendedSemester ?? 99) ||
                a.courseCode.localeCompare(b.courseCode)
        );
}

/**
 * Retrieves the remaining uncompleted catalogue courses for a student.
 */
export async function getRemainingCoursesForStudent(student, session = null) {
    const faculty = student?.faculty?.trim();
    const major = student?.major?.trim();

    if (!faculty) return [];

    const placementQuery =
        major && major.toUpperCase() !== 'UNDECLARED'
            ? [
                  { curriculumPlacements: { $elemMatch: { faculty, major } } },
                  { curriculumPlacements: { $elemMatch: { faculty, major: faculty } } },
              ]
            : [{ curriculumPlacements: { $elemMatch: { faculty, major: faculty } } }];

    // Non-elective requirements only: per the MET & DMET curriculum sheet, specific degree requirements are CORE and HUMA courses
    const allCourses = await Course.find({
        courseType: { $ne: 'ELECTIVE' },
        $or: placementQuery,
    })
        .populate('prerequisites', 'courseCode name')
        .session(session)
        .lean();

    return filterCoursesForStudentMajor({ courses: allCourses, student });
}

/**
 * Pure calculation of upcoming academic terms up to the 10th semester hard cap.
 */
export function computeUpcomingTerms(options) {
    return buildPlanningTerms(options).map((term) => ({
        ...term, allowance: calculateCreditHourLimit(options.student, term),
    }));
}

// Include real current/past terms for read-only records and future terms for
// extended private drafts. Submission has a separate one-year completion gate.
export async function getUpcomingAcademicTerms(student = null, session = null) {
    const terms = await AcademicTerm.find({})
        .select('_id academicYear season termStartDate termEndDate registrationStartDate advisingDeadline')
        .session(session)
        .lean();

    return computeUpcomingTerms({ terms, student });
}

/**
 * Validates course assignments for a graduation plan.
 */
export function validateAssignments({
    remainingCourses,
    courseAssignments,
    termsById,
    allowance,
    completedCodes,
    approvedExitExamCourseIds = new Set(),
    isDraft = false,
}) {
    const errors = [];
    const warnings = [];

    const remainingByCode = new Map(remainingCourses.map((c) => [c.courseCode, c]));
    const remainingById = new Map(remainingCourses.map((c) => [String(c._id), c]));

    const assignedCourseIds = new Set();
    const courseTermKeyMap = new Map(); // courseId -> chronoKey
    const termCreditSum = new Map(); // termId -> sum of credit hours

    for (const assignment of courseAssignments) {
        const courseIdStr = String(assignment.courseId);
        const course = remainingById.get(courseIdStr);

        if (!course) {
            errors.push(`Course with ID ${courseIdStr} is not an eligible remaining course for this student.`);
            continue;
        }

        if (assignedCourseIds.has(courseIdStr)) {
            errors.push(`Course ${course.courseCode} (${course.name}) is assigned more than once.`);
            continue;
        }
        assignedCourseIds.add(courseIdStr);

        if (assignment.fulfillmentType === 'APPROVED_EXIT_EXAM') {
            if (!approvedExitExamCourseIds.has(courseIdStr)) {
                errors.push(`Exit exam fulfillment for ${course.courseCode} requires an approved exit-exam request.`);
            }
            continue;
        }

        // Fulfillment via COURSE:
        const termIdStr = String(assignment.targetAcademicTermId);
        const term = termsById.get(termIdStr);

        if (!term) {
            errors.push(`Course ${course.courseCode} has an invalid or missing target academic term.`);
            continue;
        }

        courseTermKeyMap.set(courseIdStr, term.chronoKey);
        courseTermKeyMap.set(course.courseCode, term.chronoKey);

        // Check offering seasons
        if (Array.isArray(course.offeringSeasons) && course.offeringSeasons.length > 0) {
            if (!course.offeringSeasons.includes(term.season)) {
                const msg = `${course.courseCode} is offered in [${course.offeringSeasons.join(', ')}], but assigned to ${term.season} (${term.academicYear}).`;
                if (isDraft) warnings.push(msg);
                else errors.push(msg);
            }
        }

        // Sum credit hours
        const currentSum = termCreditSum.get(termIdStr) || 0;
        termCreditSum.set(termIdStr, currentSum + (course.creditHours || 0));
    }

    // Check credit limits per term
    for (const [termIdStr, totalCredits] of termCreditSum.entries()) {
        const term = termsById.get(termIdStr);
        if (!term) continue;

        const isSummer = term.season === 'SUMMER';
        const termLimit = isSummer ? 10 : (term.allowance || allowance);

        if (totalCredits > termLimit) {
            const msg = isSummer
                ? `Term ${term.academicYear} SUMMER has ${totalCredits} credit hours, exceeding the summer limit of 10 hours.`
                : `Term ${term.academicYear} ${term.season} has ${totalCredits} credit hours, exceeding the student's limit of ${termLimit} hours.`;
            if (isDraft) warnings.push(msg);
            else errors.push(msg);
        }
    }

    // Check prerequisite sequencing
    for (const assignment of courseAssignments) {
        if (assignment.fulfillmentType !== 'COURSE') continue;
        const course = remainingById.get(String(assignment.courseId));
        if (!course) continue;

        const courseTermKey = courseTermKeyMap.get(String(course._id));

        for (const prereq of course.prerequisites || []) {
            const prereqCode = prereq.courseCode;
            const prereqIdStr = String(prereq._id);

            // If already completed in past semesters or covered by an approved exit exam, prerequisite is fulfilled
            if (
                completedCodes.has(prereqCode) ||
                completedCodes.has(prereqIdStr) ||
                approvedExitExamCourseIds.has(prereqCode) ||
                approvedExitExamCourseIds.has(prereqIdStr)
            ) {
                continue;
            }

            // Otherwise, prereq MUST be in the graduation plan in a strictly earlier term
            const prereqTermKey = courseTermKeyMap.get(prereqIdStr) ?? courseTermKeyMap.get(prereqCode);

            if (prereqTermKey === undefined) {
                const msg = `${course.courseCode} requires prerequisite ${prereqCode}, which has not been completed or assigned to an earlier term.`;
                if (isDraft) warnings.push(msg);
                else errors.push(msg);
            } else if (prereqTermKey >= courseTermKey) {
                const msg = `${course.courseCode} is assigned to the same term or before its prerequisite ${prereqCode}. Prerequisite must be in an earlier term.`;
                if (isDraft) warnings.push(msg);
                else errors.push(msg);
            }
        }
    }

    // For final plan (Req 103, Req 107), EVERY remaining course must be assigned,
    // or when the only unassigned failed course has an approved exit-exam request.
    if (!isDraft) {
        const unassigned = remainingCourses.filter((c) => {
            const courseIdStr = String(c._id);
            if (assignedCourseIds.has(courseIdStr)) return false;
            // Unassigned course covered by approved exit exam request is allowed (Req 107)
            if (approvedExitExamCourseIds.has(courseIdStr)) return false;
            return true;
        });

        if (unassigned.length > 0) {
            errors.push(
                `Every remaining course must be assigned to complete the graduation plan (${unassigned.length} course(s) currently unassigned in the tray below).`
            );
        }
    } else {
        const unassigned = remainingCourses.filter((c) => !assignedCourseIds.has(String(c._id)));
        if (unassigned.length > 0) {
            warnings.push(`${unassigned.length} remaining course(s) are not yet assigned in this draft.`);
        }
    }

    return {
        isValid: errors.length === 0,
        errors,
        warnings,
    };
}

/**
 * Enforces plan visibility rules (Req 106, Req 114):
 * - DRAFT: visible ONLY to the creating advisor.
 * - SUBMITTED: visible to staff (advisors and coordinators), hidden from advising students until accepted.
 * - ACCEPTED: visible to staff and the advising student.
 */
export function isPlanVisibleToViewer(rawPlan, currentUserId, currentUserActor) {
    if (!rawPlan) return false;

    if (rawPlan.status === 'DRAFT') {
        return (
            currentUserActor === 'advisor' &&
            String(rawPlan.createdByAdvisorId?._id || rawPlan.createdByAdvisorId) === String(currentUserId)
        );
    }

    if (currentUserActor === 'advising_student') {
        return rawPlan.status === 'ACCEPTED';
    }

    return true;
}

/**
 * Context loader for building or viewing a graduation plan.
 */
export async function getGraduationPlanContext(studentId, currentUserId, currentUserActor) {
    const studentQuery =
        studentId === 'me' && currentUserActor === 'advising_student'
            ? { userId: currentUserId, studentType: 'ADVISING' }
            : { _id: studentId, studentType: 'ADVISING' };

    const student = await Student.findOne(studentQuery)
        .populate('userId', 'fullName gucEmail')
        .populate('assignedAdvisorId', 'fullName gucEmail')
        .populate('courseRecords.courseId', 'courseCode name creditHours')
        .lean();

    if (!student) {
        const error = new Error('Advising student not found.');
        error.status = 404;
        error.code = 'STUDENT_NOT_FOUND';
        throw error;
    }

    // Advising students can only view their own graduation plan context (Req 114)
    if (
        currentUserActor === 'advising_student' &&
        String(student.userId?._id || student.userId) !== String(currentUserId)
    ) {
        const error = new Error('You are not authorized to view another student\'s graduation plan.');
        error.status = 403;
        error.code = 'FORBIDDEN';
        throw error;
    }

    const allowance = calculateCreditHourLimit(student);
    const remainingCourses = await getRemainingCoursesForStudent(student);
    const upcomingTerms = await getUpcomingAcademicTerms(student);

    const allExitExams = await ExitExamRequest.find({
        studentId: student._id,
    })
        .populate('courseId', 'courseCode name creditHours')
        .populate('respondedByUserId', 'fullName gucEmail')
        .lean();

    const approvedExitExams = allExitExams.filter((e) => e.status === 'APPROVED');

    // Fetch existing plan
    const rawPlan = await GraduationPlan.findOne({ studentId: student._id })
        .populate('createdByAdvisorId', 'fullName gucEmail')
        .populate('respondedByUserId', 'fullName gucEmail')
        .populate('courseAssignments.courseId', 'courseCode name creditHours offeringSeasons prerequisites')
        .populate('courseAssignments.targetAcademicTermId', 'academicYear season')
        .lean();

    const plan = isPlanVisibleToViewer(rawPlan, currentUserId, currentUserActor) ? rawPlan : null;

    const currentTerm = upcomingTerms.find((term) => term.isCurrent);
    const schedule = currentTerm ? await Schedule.findOne({ studentId: student._id, academicTermId: currentTerm._id })
        .populate({ path: 'courseAssignments.courseOfferingId', select: 'courseId',
            populate: { path: 'courseId', select: 'courseCode name creditHours' } }).lean() : null;
    const currentSemesterRecord = {
        term: currentTerm || null, semesterNumber: student.currentSemester,
        scheduleState: schedule?.state || null,
        courses: schedule?.state === 'PROCESSED'
            ? schedule.courseAssignments.map((a) => a.courseOfferingId?.courseId).filter(Boolean) : [],
    };
    return {
        currentSemesterRecord,
        exitExamEligibility: getExitExamEligibility(student),
        completedCourseKeys: (student.courseRecords || [])
    .filter((r) =>
        r.status?.toLowerCase() === 'completed' && r.courseId
    )
    .flatMap((r) => [
        String(r.courseId._id || r.courseId),
        r.courseId.courseCode
    ])
    .filter(Boolean),
        student: {
            _id: String(student._id),
            studentNumber: student.studentNumber,
            fullName: student.userId?.fullName || 'Student',
            gucEmail: student.userId?.gucEmail || '',
            major: student.major,
            faculty: student.faculty,
            currentSemester: student.currentSemester,
            gpa: student.gpa,
            academicStanding: student.academicStanding,
            assignedAdvisor: student.assignedAdvisorId
                ? {
                      _id: String(student.assignedAdvisorId._id),
                      fullName: student.assignedAdvisorId.fullName,
                      gucEmail: student.assignedAdvisorId.gucEmail,
                  }
                : null,
        },
        allowance,
        remainingCourses,
        upcomingTerms,
        approvedExitExams: approvedExitExams.map((e) => ({
            _id: String(e._id),
            courseId: String(e.courseId?._id || e.courseId),
            courseCode: e.courseId?.courseCode || '',
            name: e.courseId?.name || '',
            reason: e.reason,
            status: e.status,
        })),
        exitExamRequests: allExitExams.map((e) => ({
            _id: String(e._id),
            courseId: String(e.courseId?._id || e.courseId),
            courseCode: e.courseId?.courseCode || '',
            name: e.courseId?.name || '',
            reason: e.reason,
            status: e.status,
            responseNote: e.responseNote || null,
            respondedBy: e.respondedByUserId?.fullName || null,
            submittedAt: e.submittedAt,
            respondedAt: e.respondedAt || null,
        })),
        plan,
    };
}

/**
 * Saves or creates a graduation plan (Req 103, 104, 106).
 */
export async function saveGraduationPlan({ studentId, advisorUserId, courseAssignments = [], isDraft = true }) {
    const options = { studentId, advisorUserId, courseAssignments, isDraft };
    if (isDraft) return persistGraduationPlan(options);

    // One event identity per operation, stable across driver callback retries.
    const submissionEventId = new mongoose.Types.ObjectId();
    const session = await mongoose.startSession();
    try {
        let result;
        await session.withTransaction(async () => {
            result = await persistGraduationPlan(options, session, submissionEventId);
        });
        return result;
    } finally {
        await session.endSession();
    }
}

async function persistGraduationPlan({ studentId, advisorUserId, courseAssignments, isDraft }, session = null, submissionEventId = null) {
    const student = await Student.findOne({ _id: studentId, studentType: 'ADVISING' })
        .populate('courseRecords.courseId', 'courseCode name creditHours')
        .session(session)
        .lean();
    if (!student) {
        const error = new Error('Advising student not found.');
        error.status = 404;
        error.code = 'STUDENT_NOT_FOUND';
        throw error;
    }

    let existingPlan = await GraduationPlan.findOne({ studentId }).session(session);

    if (existingPlan) {
        // Req 104: A submitted plan cannot be updated.
        if (existingPlan.status !== 'DRAFT') {
            const error = new Error('A submitted or accepted graduation plan cannot be updated.');
            error.status = 409;
            error.code = 'SUBMITTED_PLAN_CANNOT_BE_MODIFIED';
            throw error;
        }

        // Private draft access: only creating advisor can update
        if (String(existingPlan.createdByAdvisorId) !== String(advisorUserId)) {
            const error = new Error('You can only update graduation plans created by you.');
            error.status = 403;
            error.code = 'FORBIDDEN';
            throw error;
        }
    }

    const remainingCourses = await getRemainingCoursesForStudent(student, session);
    const upcomingTerms = await getUpcomingAcademicTerms(student, session);
    const termsById = new Map(upcomingTerms.map((t) => [String(t._id), t]));
    const allowance = calculateCreditHourLimit(student);

    const completedCodes = new Set(
        (student.courseRecords || [])
            .filter((r) => r.status?.toLowerCase() === 'completed')
            .flatMap((r) => [r.courseId?.courseCode, String(r.courseId?._id || r.courseId)])
            .filter(Boolean)
    );

    const approvedExitExams = await ExitExamRequest.find({
        studentId: student._id,
        status: 'APPROVED',
    }).populate('courseId', 'courseCode').session(session).lean();
    const approvedExitExamCourseIds = new Set(
        approvedExitExams.flatMap((e) => [
            String(e.courseId?._id || e.courseId),
            e.courseId?.courseCode,
        ]).filter(Boolean)
    );

    const termErrors = validatePlanTermChanges({ previous: existingPlan?.courseAssignments || [], next: courseAssignments, termsById });
    if (!isDraft) termErrors.push(...validatePlanCompletionWindow({ assignments: courseAssignments, termsById }));
    if (termErrors.length) return { plan: existingPlan, failed: true,
        validation: { isValid: false, errors: termErrors, warnings: [] } };
    // Keep history in storage, but only current/future placements satisfy the
    // remaining-course plan. Failed historical courses may be planned again.
    const validation = validateAssignments({
        remainingCourses,
        courseAssignments: courseAssignments.filter((a) => !termsById.get(String(a.targetAcademicTermId))?.isPast),
        termsById,
        allowance,
        completedCodes,
        approvedExitExamCourseIds,
        isDraft,
    });

    if (!isDraft && !validation.isValid) {
        return {
            plan: existingPlan,
            validation,
            failed: true,
        };
    }

    const sanitizedAssignments = courseAssignments.map((a) => ({
        courseId: a.courseId,
        fulfillmentType: a.fulfillmentType || 'COURSE',
        targetAcademicTermId: a.fulfillmentType === 'APPROVED_EXIT_EXAM' ? null : a.targetAcademicTermId,
        exitExamRequestId:
            a.fulfillmentType === 'APPROVED_EXIT_EXAM'
                ? a.exitExamRequestId ||
                  approvedExitExams.find((e) => String(e.courseId) === String(a.courseId))?._id
                : null,
    }));

    // Auto-fulfill unassigned courses covered by an approved exit exam (Req 107)
    for (const course of remainingCourses) {
        const cIdStr = String(course._id);
        const alreadyAssigned = sanitizedAssignments.some((a) => String(a.courseId) === cIdStr);
        if (!alreadyAssigned && approvedExitExamCourseIds.has(cIdStr)) {
            const exitReq = approvedExitExams.find((e) => String(e.courseId) === cIdStr);
            sanitizedAssignments.push({
                courseId: course._id,
                fulfillmentType: 'APPROVED_EXIT_EXAM',
                targetAcademicTermId: null,
                exitExamRequestId: exitReq?._id || null,
            });
        }
    }

    const targetStatus = isDraft ? 'DRAFT' : 'SUBMITTED';

    if (!isDraft) {
        // Serialize first submissions too: the existing plan schema has no unique
        // student index. A real version write makes competing transactions retry
        // and re-read the submitted plan instead of creating two plans/events.
        const lock = await Student.updateOne(
            { _id: student._id }, { $inc: { __v: 1 } }, { session },
        );
        if (lock.matchedCount !== 1) {
            throw Object.assign(new Error('Student changed. Refresh and try again.'), {
                status: 409, code: 'GRADUATION_PLAN_CHANGED',
            });
        }
        const submission = {
            courseAssignments: sanitizedAssignments,
            status: 'SUBMITTED',
            submittedAt: new Date(),
            coordinatorDecision: 'PENDING',
        };
        if (existingPlan) {
            existingPlan = await GraduationPlan.findOneAndUpdate(
                { _id: existingPlan._id, status: 'DRAFT', createdByAdvisorId: advisorUserId, __v: existingPlan.__v },
                { $set: submission, $inc: { __v: 1 } },
                { new: true, runValidators: true, session },
            );
            if (!existingPlan) {
                throw Object.assign(new Error('Graduation plan changed. Refresh and try again.'), {
                    status: 409, code: 'GRADUATION_PLAN_CHANGED',
                });
            }
        } else {
            [existingPlan] = await GraduationPlan.create([
                { studentId, createdByAdvisorId: advisorUserId, ...submission },
            ], { session });
        }
        await notifyGraduationPlanSubmitted({ planId: existingPlan._id, submissionEventId, session });
    } else if (existingPlan) {
        existingPlan.courseAssignments = sanitizedAssignments;
        existingPlan.status = targetStatus;
        if (!isDraft) {
            existingPlan.submittedAt = new Date();
        }
        await existingPlan.save();
    } else {
        existingPlan = await GraduationPlan.create({
            studentId,
            createdByAdvisorId: advisorUserId,
            courseAssignments: sanitizedAssignments,
            status: targetStatus,
            submittedAt: isDraft ? null : new Date(),
            coordinatorDecision: 'PENDING',
        });
    }

    const populated = await GraduationPlan.findById(existingPlan._id)
        .populate('createdByAdvisorId', 'fullName gucEmail')
        .populate('courseAssignments.courseId', 'courseCode name creditHours offeringSeasons prerequisites')
        .populate('courseAssignments.targetAcademicTermId', 'academicYear season')
        .session(session)
        .lean();

    return {
        plan: populated,
        validation,
    };
}

/**
 * Deletes a draft graduation plan (Req 105).
 */
export async function deleteGraduationPlan({ studentId, advisorUserId }) {
    const existingPlan = await GraduationPlan.findOne({ studentId });
    if (!existingPlan) {
        const error = new Error('No graduation plan found for this student.');
        error.status = 404;
        error.code = 'PLAN_NOT_FOUND';
        throw error;
    }

    // Req 105: A submitted plan cannot be deleted.
    if (existingPlan.status !== 'DRAFT') {
        const error = new Error('A submitted or accepted graduation plan cannot be deleted.');
        error.status = 409;
        error.code = 'SUBMITTED_PLAN_CANNOT_BE_DELETED';
        throw error;
    }

    // Only creating advisor can delete their draft
    if (String(existingPlan.createdByAdvisorId) !== String(advisorUserId)) {
        const error = new Error('You can only delete graduation plans created by you.');
        error.status = 403;
        error.code = 'FORBIDDEN';
        throw error;
    }

    await existingPlan.deleteOne();

    return {
        success: true,
        message: 'Draft graduation plan deleted successfully.',
    };
}

/**
 * Lists submitted graduation plans (Req 110, 112).
 * - Advisors see plans they submitted (status in ['SUBMITTED', 'ACCEPTED']).
/**
 * Normalizes a Date or ISO date string into YYYY-MM-DD.
 */
function toIsoDateOnly(value) {
    if (!value) return null;
    const d = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(d.getTime())) return null;
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

/**
 * Pure filtering helper for submitted graduation plans (Req 110, 111, 112).
 * - Private drafts (status: 'DRAFT') are strictly excluded.
 * - Filters by status, advisorId, submissionDate (and optional submittedFrom / submittedTo), and search.
 */
export function filterSubmittedGraduationPlans(
    plans,
    { status = null, advisorId = null, submissionDate = null, submittedFrom = null, submittedTo = null, search = '' } = {}
) {
    const normalizedStatus = status ? String(status).trim().toUpperCase() : '';
    const normalizedAdvisor = advisorId ? String(advisorId).trim() : '';
    const normalizedDate = submissionDate ? String(submissionDate).trim() : '';
    const normalizedFrom = submittedFrom ? String(submittedFrom).trim() : '';
    const normalizedTo = submittedTo ? String(submittedTo).trim() : '';
    const q = search ? String(search).trim().toLowerCase() : '';

    return (plans || []).filter((p) => {
        // Private drafts are strictly excluded (Req 110, 111)
        if (!p || p.status === 'DRAFT' || !['SUBMITTED', 'ACCEPTED'].includes(p.status)) {
            return false;
        }

        if (normalizedStatus && normalizedStatus !== 'ALL') {
            if (p.status !== normalizedStatus) return false;
        }

        if (normalizedAdvisor && normalizedAdvisor !== 'ALL') {
            const planAdvisorId = String(p.advisor?._id || p.createdByAdvisorId?._id || p.createdByAdvisorId || '');
            const planAdvisorName = (p.advisor?.fullName || p.createdByAdvisorId?.fullName || '').toLowerCase();
            const planAdvisorEmail = (p.advisor?.gucEmail || p.createdByAdvisorId?.gucEmail || '').toLowerCase();
            const advisorQuery = normalizedAdvisor.toLowerCase();
            if (
                planAdvisorId !== normalizedAdvisor &&
                !planAdvisorName.includes(advisorQuery) &&
                !planAdvisorEmail.includes(advisorQuery)
            ) {
                return false;
            }
        }

        if (normalizedDate || normalizedFrom || normalizedTo) {
            const subDateOnly = toIsoDateOnly(p.submittedAt);
            if (!subDateOnly) return false;
            if (normalizedDate && subDateOnly !== normalizedDate) return false;
            if (normalizedFrom && subDateOnly < normalizedFrom) return false;
            if (normalizedTo && subDateOnly > normalizedTo) return false;
        }

        if (q) {
            const studentId = p.student?.studentNumber?.toLowerCase() || '';
            const studentName = p.student?.fullName?.toLowerCase() || '';
            const advisorName = p.advisor?.fullName?.toLowerCase() || '';
            const advisorEmail = p.advisor?.gucEmail?.toLowerCase() || '';
            if (
                !studentId.includes(q) &&
                !studentName.includes(q) &&
                !advisorName.includes(q) &&
                !advisorEmail.includes(q)
            ) {
                return false;
            }
        }

        return true;
    });
}

/**
 * Lists submitted graduation plans (Req 110, 111, 112).
 * - Advisors see plans they submitted.
 * - Coordinators see all submitted plans across all advisors.
 * - Private drafts (status: 'DRAFT') remain strictly excluded.
 * - Filterable by status, Advisor, and submission date (Req 111).
 * - Searchable by Student ID, Advisor's name, or Advisor's GUC email (Req 112).
 */
export async function listSubmittedGraduationPlans({
    userRole,
    userId,
    search = '',
    status = null,
    advisorId = null,
    submissionDate = null,
    submittedFrom = null,
    submittedTo = null,
}) {
    const query = {
        status: { $in: ['SUBMITTED', 'ACCEPTED'] },
    };

    if (status && status.toUpperCase() === 'DRAFT') {
        // Private drafts are strictly excluded even if explicitly queried
        return [];
    }

    if (status && ['SUBMITTED', 'ACCEPTED'].includes(status.toUpperCase())) {
        query.status = status.toUpperCase();
    }

    if (userRole === 'advisor') {
        query.createdByAdvisorId = userId;
    }

    const plans = await GraduationPlan.find(query)
        .populate({
            path: 'studentId',
            select: 'studentNumber major currentSemester gpa faculty academicStanding',
            populate: { path: 'userId', select: 'fullName gucEmail' },
        })
        .populate('createdByAdvisorId', 'fullName gucEmail')
        .populate('respondedByUserId', 'fullName gucEmail')
        .populate('courseAssignments.courseId', 'courseCode name creditHours offeringSeasons')
        .populate('courseAssignments.targetAcademicTermId', 'academicYear season')
        .sort({ submittedAt: -1 })
        .lean();

    const formatted = plans.map((p) => ({
        _id: String(p._id),
        student: p.studentId
            ? {
                  _id: String(p.studentId._id),
                  studentNumber: p.studentId.studentNumber,
                  fullName: p.studentId.userId?.fullName || 'Student',
                  gucEmail: p.studentId.userId?.gucEmail || '',
                  major: p.studentId.major,
                  currentSemester: p.studentId.currentSemester,
                  gpa: p.studentId.gpa,
                  faculty: p.studentId.faculty,
                  academicStanding: p.studentId.academicStanding,
              }
            : null,
        advisor: p.createdByAdvisorId
            ? {
                  _id: String(p.createdByAdvisorId._id),
                  fullName: p.createdByAdvisorId.fullName,
                  gucEmail: p.createdByAdvisorId.gucEmail,
              }
            : null,
        respondedBy: p.respondedByUserId
            ? {
                  _id: String(p.respondedByUserId._id),
                  fullName: p.respondedByUserId.fullName,
                  gucEmail: p.respondedByUserId.gucEmail,
              }
            : null,
        status: p.status,
        coordinatorDecision: p.coordinatorDecision,
        responseNote: p.responseNote || null,
        submittedAt: p.submittedAt,
        respondedAt: p.respondedAt || null,
        courseCount: p.courseAssignments?.length || 0,
        totalCreditHours: (p.courseAssignments || []).reduce(
            (acc, a) => acc + (a.courseId?.creditHours || 0),
            0
        ),
        courseAssignments: p.courseAssignments || [],
        decisionHistory: p.decisionHistory || [],
    }));

    return filterSubmittedGraduationPlans(formatted, {
        status,
        advisorId: userRole === 'coordinator' ? advisorId : null,
        submissionDate,
        submittedFrom,
        submittedTo,
        search,
    });
}

/**
 * Reviews a submitted graduation plan (Req 113).
 * - Coordinator accepts or rejects plan with a response note.
 * - Acceptance confirms that the student can complete the remaining graduation requirements within one year.
 * - Rejection returns the plan to its creating Advisor as a private draft that can be corrected and resubmitted.
 */
export async function reviewSubmittedGraduationPlan({
    planId,
    coordinatorUserId,
    decision,
    responseNote,
}) {
    return mongoose.connection.transaction(async (session) => {
        const dec = decision?.toUpperCase();
        if (!['ACCEPTED', 'REJECTED'].includes(dec)) {
            const error = new Error("Decision must be either 'ACCEPTED' or 'REJECTED'.");
            error.status = 400;
            error.code = 'INVALID_DECISION';
            throw error;
        }

        if (!responseNote || !responseNote.trim()) {
            const error = new Error('A response note is required when accepting or rejecting a graduation plan.');
            error.status = 400;
            error.code = 'RESPONSE_NOTE_REQUIRED';
            throw error;
        }

        const plan = await GraduationPlan.findById(planId).session(session);
        if (!plan) {
            const error = new Error('Graduation plan not found.');
            error.status = 404;
            error.code = 'PLAN_NOT_FOUND';
            throw error;
        }

        if (plan.status !== 'SUBMITTED') {
            const error = new Error('Only submitted graduation plans can be reviewed.');
            error.status = 400;
            error.code = plan.status === 'DRAFT' ? 'PLAN_IS_DRAFT' : 'PLAN_ALREADY_DECIDED';
            throw error;
        }

        if (dec === 'ACCEPTED') {
            const termIds = plan.courseAssignments.filter((a) => a.fulfillmentType !== 'APPROVED_EXIT_EXAM').map((a) => a.targetAcademicTermId);
            const terms = await AcademicTerm.find({ _id: { $in: termIds } }).session(session).lean();
            const errors = validatePlanCompletionWindow({ assignments: plan.courseAssignments,
                termsById: new Map(terms.map((term) => [String(term._id), term])), referenceDate: plan.submittedAt });
            if (errors.length) throw Object.assign(new Error(errors.join(' ')), { status: 400, code: 'PLAN_OUTSIDE_ONE_YEAR' });
        }
        const now = new Date();
        const cleanNote = responseNote.trim();

        plan.coordinatorDecision = dec;
        plan.responseNote = cleanNote;
        plan.respondedByUserId = coordinatorUserId;
        plan.respondedAt = now;

        plan.decisionHistory.push({
            decision: dec,
            responseNote: cleanNote,
            respondedByUserId: coordinatorUserId,
            respondedAt: now,
        });

        if (dec === 'ACCEPTED') {
            plan.status = 'ACCEPTED';
        } else {
            // Rejection returns the plan to its creating Advisor as a private draft that can be corrected and resubmitted (Req 113)
            plan.status = 'DRAFT';
            plan.submittedAt = null;
        }

        const saved = await GraduationPlan.updateOne({ _id: plan._id, status: 'SUBMITTED', __v: plan.__v },
          { $set: { coordinatorDecision: dec, responseNote: cleanNote, respondedByUserId: coordinatorUserId,
            respondedAt: now, status: plan.status, submittedAt: plan.submittedAt, decisionHistory: plan.decisionHistory }, $inc: { __v: 1 } },
          { session, runValidators: true });
        if (saved.modifiedCount !== 1) throw Object.assign(new Error('The plan changed.'), { status: 409, code: 'GRADUATION_PLAN_CHANGED' });
        await notifyStudentEvent({ studentId: plan.studentId, type: 'GRADUATION_PLAN_DECIDED',
          message: `Your graduation plan has been ${dec.toLowerCase()}.`, entityType: 'GraduationPlan', entityId: plan._id,
          eventKey: `graduation-plan:${plan._id}:decision:${plan.decisionHistory.length}`, session });

        const populated = await GraduationPlan.findById(plan._id)
            .populate({
                path: 'studentId',
                select: 'studentNumber major currentSemester gpa faculty academicStanding',
                populate: { path: 'userId', select: 'fullName gucEmail' },
            })
            .populate('createdByAdvisorId', 'fullName gucEmail')
            .populate('respondedByUserId', 'fullName gucEmail')
            .populate('courseAssignments.courseId', 'courseCode name creditHours offeringSeasons')
            .populate('courseAssignments.targetAcademicTermId', 'academicYear season')
            .session(session).lean();

        return populated;
    });
}

/**
 * Fetches a single submitted graduation plan with full details for review (Req 110, 113).
 */
export async function getSubmittedGraduationPlanById({ planId, userRole, userId }) {
    const plan = await GraduationPlan.findById(planId)
        .populate({
            path: 'studentId',
            select: 'studentNumber major currentSemester gpa faculty academicStanding',
            populate: { path: 'userId', select: 'fullName gucEmail' },
        })
        .populate('createdByAdvisorId', 'fullName gucEmail')
        .populate('respondedByUserId', 'fullName gucEmail')
        .populate('courseAssignments.courseId', 'courseCode name creditHours offeringSeasons prerequisites')
        .populate('courseAssignments.targetAcademicTermId', 'academicYear season')
        .lean();

    if (!plan) {
        const error = new Error('Graduation plan not found.');
        error.status = 404;
        error.code = 'PLAN_NOT_FOUND';
        throw error;
    }

    // Role visibility check:
    if (plan.status === 'DRAFT') {
        const isCreator = userRole === 'advisor' && String(plan.createdByAdvisorId?._id) === String(userId);
        if (!isCreator) {
            const error = new Error('Private draft plans are visible only to the creating advisor.');
            error.status = 403;
            error.code = 'FORBIDDEN';
            throw error;
        }
    } else if (userRole === 'advisor') {
        const isCreator = String(plan.createdByAdvisorId?._id) === String(userId);
        if (!isCreator) {
            const error = new Error('Advisors can view only graduation plans they submitted.');
            error.status = 403;
            error.code = 'FORBIDDEN';
            throw error;
        }
    }

    return plan;
}
