// Academic history service for requirements 54 and 55.
// Authorization is enforced at the route level via requireAdvisingReader.
// This service only reads; it never mutates student data.
import mongoose from 'mongoose';
import { Student } from '../../models/Student.js';
import { Course } from '../../models/Course.js';
import { AcademicTerm } from '../../models/AcademicTerm.js';

// ─── Req 54: full academic history ───────────────────────────────────────────
// Returns:
//   advisor         – { id, fullName, gucEmail }
//   major, gpa, completedHours, currentSemester
//   completedCourses  – courses with status 'completed', with grade + term label
//   currentCourses    – courses currently registered (from the active schedule)
//                       We don't have schedule data wired yet, so we return []
//                       with a clear note; this is an explicit tracked gap.
//   remainingCourses  – catalogue courses not yet completed for the student's major
export async function readAcademicHistory(studentId) {
    // Fetch student with populated courseRecords
    const student = await Student.findOne({
        _id: studentId,
        studentType: 'ADVISING',
    })
        .select(
            '_id studentNumber userId assignedAdvisorId major faculty ' +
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
    // All catalogue courses that have a placement for the student's major
    // and have NOT been completed yet.
    const allCourses = await Course.find({
        'curriculumPlacements.facultyOrMajor': student.major,
    })
        .select('courseCode name creditHours courseType offeringSeasons prerequisites isEnglishRequirement curriculumPlacements')
        .populate({ path: 'prerequisites', select: 'courseCode name' })
        .lean();

    const remainingCourses = allCourses
        .filter((c) => !completedCodes.has(c.courseCode))
        .map((c) => {
            const placement = c.curriculumPlacements.find(
                (p) => p.facultyOrMajor === student.major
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
        studentNumber: student.studentNumber,
        fullName: student.userId?.fullName ?? null,
        gucEmail: student.userId?.gucEmail ?? null,
        major: student.major,
        faculty: student.faculty,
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
        // Current courses come from the schedule collection (not yet wired).
        // Return empty array with a flag so the frontend can show a clear note.
        currentCourses: [],
        currentCoursesNote: 'Current registered courses require schedule integration (not yet implemented).',
        remainingCourses,
    };
}

// ─── Req 55: year-specific transcript ────────────────────────────────────────
// Groups all course records for the requested academicYear into
// WINTER / SPRING / SUMMER / FIRST_MAKEUP / SECOND_MAKEUP buckets.
// academicYear format: "2025/2026"
export async function readTranscript(studentId, academicYear) {
    const student = await Student.findOne({
        _id: studentId,
        studentType: 'ADVISING',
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

    // Filter to records that belong to the requested academic year
    const yearRecords = student.courseRecords.filter(
        (r) => r.academicTermId?.academicYear === academicYear && r.courseId
    );

    // Build a map: season → records[]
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
            // REGULAR — bucket by the term's season
            const season = r.academicTermId?.season;
            if (season && buckets[season]) {
                buckets[season].push(entry);
            }
        }
    }

    // Get the distinct academic years that have any records, so the frontend
    // can render a year picker with only valid options.
    const allTermIds = student.courseRecords
        .map((r) => r.academicTermId?._id)
        .filter(Boolean);
    const terms = await AcademicTerm.find({ _id: { $in: allTermIds } })
        .select('academicYear')
        .lean();
    const availableYears = [...new Set(terms.map((t) => t.academicYear))].sort();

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
