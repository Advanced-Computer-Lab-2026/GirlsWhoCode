// Academic history service for requirements 54 and 55.
// Authorization is enforced at the route level via requireAcademicReader.
// This service only reads; it never mutates student data.
import { Schedule } from '../../models/Schedule.js';
import '../../models/CourseOffering.js';
import { attendedYears, coursesFromSchedule, registeredCourses } from './academicRecords.js';
import { Student } from '../../models/Student.js';
import { Course } from '../../models/Course.js';
import { AcademicTerm } from '../../models/AcademicTerm.js';

// â”€â”€â”€ Req 54: full academic history â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// Returns:
//   advisor         â€“ { id, fullName, gucEmail }
//   major, gpa, completedHours, currentSemester
//   completedCourses  â€“ courses with status 'completed', with grade + term label
//   currentCourses    â€“ courses currently registered (from the active schedule)
//                       Only processed schedules in the explicitly selected term count.
//   remainingCourses  â€“ catalogue courses not yet completed for the student's major
// Lightweight own-student header for Academic Records. Avoid reading the entire
// course catalogue and processing a schedule before Current Courses can mount.
export async function readAcademicOverview(studentId) {
    const student = await Student.findOne({ _id: studentId, studentType: 'ADVISING' })
        .select('_id studentNumber studentType userId assignedAdvisorId major faculty currentSemester gpa completedHours academicStanding courseRecords.academicTermId')
        .populate({ path: 'userId', select: '_id fullName gucEmail' })
        .populate({ path: 'assignedAdvisorId', select: '_id fullName gucEmail' })
        .populate({ path: 'courseRecords.academicTermId', select: 'academicYear season' })
        .lean();
    if (!student) return null;
    return {
        studentId: String(student._id),
        studentType: student.studentType,
        studentNumber: student.studentNumber,
        fullName: student.userId?.fullName ?? null,
        gucEmail: student.userId?.gucEmail ?? null,
        major: student.major,
        faculty: student.faculty,
        currentSemester: student.currentSemester,
        gpa: student.gpa,
        completedHours: student.completedHours,
        academicStanding: student.academicStanding,
        advisor: student.assignedAdvisorId ? {
            id: String(student.assignedAdvisorId._id),
            fullName: student.assignedAdvisorId.fullName,
            gucEmail: student.assignedAdvisorId.gucEmail,
        } : null,
        availableYears: attendedYears(student.courseRecords),
    };
}

export async function readAcademicHistory(studentId, termId, { includeNormal = false, includePlannedCourses = false } = {}) {
    // Fetch student with populated courseRecords
    const student = await Student.findOne({
        _id: studentId,
        studentType: includeNormal ? { $in: ['ADVISING', 'NORMAL'] } : 'ADVISING',
    })
        .select(
            '_id studentNumber studentType userId assignedAdvisorId major faculty ' +
            'currentSemester gpa completedHours academicStanding courseRecords'
        )
        .populate({ path: 'userId', select: '_id fullName gucEmail' })
        .populate({ path: 'assignedAdvisorId', select: '_id fullName gucEmail' })
        .populate({
            path: 'courseRecords.courseId',
            select: 'courseCode name creditHours courseType prerequisites offeringSeasons isEnglishRequirement',
            populate: { path: 'prerequisites', select: 'courseCode name' },
        })
        .populate({
            path: 'courseRecords.academicTermId',
            select: 'academicYear season',
        })
        .lean();

    if (!student) return null;
    if (student.courseRecords.some((record) => !record.courseId || !record.academicTermId)) {
        throw Object.assign(new Error('Academic records contain missing course or term references.'), { status: 409, code: 'ACADEMIC_DATA_INCOMPLETE' });
    }

    const availableTerms = await AcademicTerm.find({})
        .select('_id academicYear season termStartDate termEndDate')
        .sort({ academicYear: -1, season: 1 })
        .lean();
    if (termId && !availableTerms.some((term) => String(term._id) === termId)) {
        throw Object.assign(new Error('Select an existing academic term.'), { status: 400, code: 'INVALID_TERM' });
    }

    const now = new Date();
    const activeTerm = availableTerms.find(
        (t) => t.termStartDate && t.termEndDate && new Date(t.termStartDate) <= now && now <= new Date(t.termEndDate)
    );
    const effectiveTermId = termId || (activeTerm ? String(activeTerm._id) : null);

    const normalStudent = student.studentType === 'NORMAL';
    const scheduleType = normalStudent ? 'STANDARD' : 'ADVISING';
    const schedule = effectiveTermId
        ? await Schedule.findOne({ studentId, academicTermId: effectiveTermId, scheduleType })
              .populate({
                  path: 'courseAssignments.courseOfferingId',
                  select: 'courseId academicTermId',
                  populate: { path: 'courseId', select: 'courseCode name creditHours courseType' },
              })
              .lean()
        : null;

    let currentCourses = [];
    let currentCoursesNote = null;
    let scheduleState = null;

    if (!effectiveTermId) {
        currentCoursesNote = 'Select a term to view registered courses.';
    } else if (!schedule) {
        currentCoursesNote = normalStudent
            ? 'No standard schedule found for the selected term.'
            : 'No advising schedule found for the selected term.';
    } else {
        scheduleState = schedule.state;
        if (schedule.state === 'PROCESSED') {
            currentCourses = registeredCourses(schedule, effectiveTermId);
            currentCoursesNote = null;
        } else if (normalStudent) {
            currentCoursesNote = 'Registered courses will appear once the standard schedule is processed.';
        } else if (schedule.state === 'DRAFT') {
            currentCourses = [];
            currentCoursesNote = 'Advising schedule for this term is currently under revision. Registered courses will appear once processed.';
        } else if (schedule.state === 'READY_FOR_STUDENT_REVIEW') {
            currentCourses = [];
            currentCoursesNote = 'Advising schedule is currently under student review and awaiting final processing.';
        } else {
            currentCourses = [];
            currentCoursesNote = `Advising schedule is currently in ${schedule.state.replace(/_/g, ' ').toLowerCase()} state. Registered courses will appear once processed.`;
        }
    }

    const plannedCourses = includePlannedCourses && !normalStudent
        && ['DRAFT', 'READY_FOR_STUDENT_REVIEW'].includes(scheduleState)
        ? coursesFromSchedule(schedule, effectiveTermId)
        : null;

    // ── Completed courses (status = 'completed') ──────────────────────────────
    const completedCourses = student.courseRecords
        .filter((r) => r.status === 'completed' && r.courseId)
        .map((r) => ({
            courseCode: r.courseId.courseCode,
            name: r.courseId.name,
            creditHours: r.courseId.creditHours,
            courseType: r.courseId.courseType,
            grade: r.grade ?? null,
            attemptType: r.attemptType,
            term: r.academicTermId
                ? { academicYear: r.academicTermId.academicYear, season: r.academicTermId.season }
                : null,
        }));

    // Set of completed course codes for remaining-courses calculation
    const completedCodes = new Set(
        student.courseRecords
            .filter((r) => r.status === 'completed' && r.courseId)
            .map((r) => r.courseId.courseCode)
    );

    // ── Remaining courses ─────────────────────────────────────────────────────
    // All catalogue courses that have a placement for the student's major or faculty
    // and have NOT been completed yet.
    const isMajorUndeclared = !student.major || String(student.major).trim().toUpperCase() === 'UNDECLARED';
    const allCourses = student.faculty ? await Course.find({
        $or: [
            { curriculumPlacements: { $elemMatch: { faculty: student.faculty, major: student.major } } },
            { curriculumPlacements: { $elemMatch: { faculty: student.faculty, major: student.faculty } } },
        ],
    })
        .select('courseCode name creditHours courseType offeringSeasons prerequisites isEnglishRequirement curriculumPlacements')
        .populate({ path: 'prerequisites', select: 'courseCode name' })
        .lean() : [];

    const remainingCourses = allCourses
        .filter((c) => !completedCodes.has(c.courseCode))
        .map((c) => {
            const placement = c.curriculumPlacements.find(
                (p) => p.faculty === student.faculty && p.major === student.major
            ) ?? c.curriculumPlacements.find(
                (p) => p.faculty === student.faculty && p.major === student.faculty
            );
            return {
                courseCode: c.courseCode,
                name: c.name,
                creditHours: c.creditHours,
                courseType: c.courseType,
                recommendedSemester: placement?.recommendedSemester ?? null,
                offeringSeasons: c.offeringSeasons,
                isEnglishRequirement: c.isEnglishRequirement,
                prerequisites: (c.prerequisites ?? []).map((p) => ({
                    courseCode: p.courseCode,
                    name: p.name,
                })),
            };
        })
        .sort((a, b) => (a.recommendedSemester ?? 99) - (b.recommendedSemester ?? 99));

    return {
        // The own-student Current Courses view needs this identifier for Req 32/33.
        // Returning it avoids an additional profile fetch and preserves the existing ownership checks.
        studentId: String(student._id),
        studentNumber: student.studentNumber,
        fullName: student.userId?.fullName ?? null,
        gucEmail: student.userId?.gucEmail ?? null,
        major: student.major,
        faculty: student.faculty,
        studentType: student.studentType,
        isMajorUndeclared,
        currentSemester: student.currentSemester,
        gpa: student.gpa,
        completedHours: student.completedHours,
        academicStanding: student.academicStanding,
        advisor: student.assignedAdvisorId
            ? {
                  id: String(student.assignedAdvisorId._id),
                  fullName: student.assignedAdvisorId.fullName,
                  gucEmail: student.assignedAdvisorId.gucEmail,
              }
            : null,
        completedCourses,
        availableYears: attendedYears(student.courseRecords),
        availableTerms: availableTerms.map((term) => ({ id: String(term._id), academicYear: term.academicYear, season: term.season })),
        selectedTermId: effectiveTermId ?? null,
        activeTerm: activeTerm
            ? { id: String(activeTerm._id), academicYear: activeTerm.academicYear, season: activeTerm.season }
            : null,
        scheduleState,
        currentCourses,
        currentCoursesNote,
        ...(plannedCourses !== null && { plannedCourses }),
        remainingCourses,
    };
}

// â”€â”€â”€ Req 55: year-specific transcript â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// Groups all course records for the requested academicYear into
// WINTER / SPRING / SUMMER / FIRST_MAKEUP / SECOND_MAKEUP buckets.
// academicYear format: "2025/2026"
export async function readTranscript(studentId, academicYear, { includeNormal = false } = {}) {
    const student = await Student.findOne({
        _id: studentId,
        studentType: includeNormal ? { $in: ['ADVISING', 'NORMAL'] } : 'ADVISING',
    })
        .select('_id studentNumber userId major gpa completedHours currentSemester academicStanding courseRecords')
        .populate({ path: 'userId', select: '_id fullName gucEmail' })
        .populate({
            path: 'courseRecords.courseId',
            select: 'courseCode name creditHours courseType',
        })
        .populate({
            path: 'courseRecords.academicTermId',
            select: 'academicYear season',
        })
        .lean();

    if (!student) return null;
    if (student.courseRecords.some((record) => !record.courseId || !record.academicTermId)) {
        throw Object.assign(new Error('Academic records contain missing course or term references.'), { status: 409, code: 'ACADEMIC_DATA_INCOMPLETE' });
    }

    // Filter to records that belong to the requested academic year
    const yearRecords = student.courseRecords.filter(
        (r) => r.academicTermId?.academicYear === academicYear && r.courseId
    );

    // Build a map: season â†’ records[]
    // The schema stores attempt types REGULAR, FIRST_MAKEUP, SECOND_MAKEUP.
    // REGULAR records group by their season (WINTER/SPRING/SUMMER).
    // Makeup records get their own bucket by attemptType.
    const buckets = {
        WINTER: [],
        SPRING: [],
        SUMMER: [],
        FIRST_MAKEUP: [],
        SECOND_MAKEUP: [],
    };

    for (const r of yearRecords) {
        const entry = {
            courseCode: r.courseId.courseCode,
            name: r.courseId.name,
            creditHours: r.courseId.creditHours,
            courseType: r.courseId.courseType,
            status: r.status,
            grade: r.grade ?? null,
            attemptType: r.attemptType,
        };

        if (r.attemptType === 'FIRST_MAKEUP') {
            buckets.FIRST_MAKEUP.push(entry);
        } else if (r.attemptType === 'SECOND_MAKEUP') {
            buckets.SECOND_MAKEUP.push(entry);
        } else {
            // REGULAR â€” bucket by the term's season
            const season = r.academicTermId?.season;
            if (season && buckets[season]) {
                buckets[season].push(entry);
            }
        }
    }

    // Get the distinct academic years that have any records, so the frontend
    // can render a year picker with only valid options.
    const availableYears = attendedYears(student.courseRecords);
    if (!availableYears.includes(academicYear)) {
        throw Object.assign(new Error('No attendance records exist for this academic year.'), { status: 400, code: 'INVALID_ACADEMIC_YEAR' });
    }

    return {
        studentNumber: student.studentNumber,
        fullName: student.userId?.fullName ?? null,
        gucEmail: student.userId?.gucEmail ?? null,
        major: student.major,
        gpa: student.gpa,
        completedHours: student.completedHours,
        academicYear,
        results: buckets,
        availableYears,
    };
}
