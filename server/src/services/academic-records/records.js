const seasons = ['WINTER', 'SPRING', 'SUMMER'];
const attempts = ['REGULAR', 'FIRST_MAKEUP', 'SECOND_MAKEUP'];
const id = (value) => String(value);

// Pure preparation of canonical records. No grade calculation or equivalency inference.
export function buildAcademicRecords({ student, courses, terms, currentCourseIds = null, remainingCourseIds = null }) {
    const catalogue = new Map(courses.map((course) => [id(course._id), course]));
    const termMap = new Map(terms.map((term) => [id(term._id), term]));
    function courseView(courseId) {
        const course = catalogue.get(id(courseId));
        if (!course) throw new Error('Academic records reference an unavailable course.');
        return {
            id: id(course._id), courseCode: course.courseCode ?? course.code, name: course.name,
            creditHours: course.creditHours,
        };
    }
    const records = student.courseRecords.map((record, index) => {
        const term = termMap.get(id(record.academicTermId));
        if (!term || !seasons.includes(term.season) || !attempts.includes(record.attemptType)) {
            throw new Error('Academic records contain an unresolved term or attempt type.');
        }
        return {
            ...courseView(record.courseId), recordKey: `${id(student._id)}:${index}`,
            academicYear: term.academicYear, season: term.season,
            attemptType: record.attemptType, status: record.status, grade: record.grade ?? null,
        };
    });
    const years = [...new Set(records.map((record) => record.academicYear))].sort().reverse();
    const uniqueCourses = (ids) => [...new Set(ids.map(id))].map(courseView);
    return {
        studentId: id(student._id), studentNumber: student.studentNumber ?? student.studentId,
        major: student.major, gpa: student.gpa, completedHours: student.completedHours,
        currentSemester: student.currentSemester,
        assignedAdvisorId: student.assignedAdvisorId == null ? null : id(student.assignedAdvisorId),
        completedCourses: records.filter((record) => String(record.status).toLowerCase() === 'completed'),
        currentCourses: currentCourseIds === null ? null : uniqueCourses(currentCourseIds),
        remainingCourses: remainingCourseIds === null ? null : uniqueCourses(remainingCourseIds).map((view) => {
            const course = catalogue.get(view.id);
            return { ...view, prerequisites: course.prerequisites.map(courseView), offeringSeasons: [...course.offeringSeasons] };
        }),
        years, records,
    };
}

export function buildTranscript(academicRecords, academicYear) {
    if (typeof academicYear !== 'string' || !academicRecords.years.includes(academicYear)) {
        throw new RangeError('Select an academic year present in the student records.');
    }
    const records = academicRecords.records.filter((record) => record.academicYear === academicYear);
    return {
        studentId: academicRecords.studentId,
        studentNumber: academicRecords.studentNumber,
        academicYear,
        sections: seasons.flatMap((season) => attempts.map((attemptType) => ({
            season, attemptType,
            courses: records.filter((record) => record.season === season && record.attemptType === attemptType),
        })).filter((section) => section.courses.length)),
    };
}
