// Presentation only: no elective quota or degree-completion inference.
export function groupRemainingCourses(courses = []) {
    return {
        nonElectives: courses.filter((course) => course.courseType !== 'ELECTIVE'),
        electives: courses.filter((course) => course.courseType === 'ELECTIVE'),
    };
}
