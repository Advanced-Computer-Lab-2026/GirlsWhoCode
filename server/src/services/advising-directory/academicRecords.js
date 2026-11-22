export function attendedYears(records = []) {
    return [...new Set(records.map((record) => record.academicTermId?.academicYear).filter(Boolean))].sort();
}

export function registeredCourses(schedule, termId) {
    return schedule?.state === 'PROCESSED' ? coursesFromSchedule(schedule, termId) : [];
}

export function coursesFromSchedule(schedule, termId) {
    const courses = new Map();
    for (const assignment of schedule.courseAssignments) {
        const offering = assignment.courseOfferingId;
        const course = offering?.courseId;
        if (!course || String(offering.academicTermId) !== termId) {
            throw Object.assign(new Error('A registered course reference is missing or belongs to another term.'), { status: 409, code: 'ACADEMIC_DATA_INCOMPLETE' });
        }
        courses.set(String(course._id), { courseCode: course.courseCode, name: course.name, creditHours: course.creditHours, courseType: course.courseType });
    }
    return [...courses.values()];
}
