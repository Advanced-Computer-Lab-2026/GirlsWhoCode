import { displayStatus, displayValue } from './presentation.js';

export function AcademicCourseTable({ title, courses, mode = 'current' }) {
    return <section className="space-y-3">
        <h2 className="text-lg font-semibold">{title}</h2>
        {courses == null ? <p role="status">This information is not available yet.</p> : courses.length === 0 ? <p>No courses to display.</p> :
            <div className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full text-left text-sm">
                    <caption className="sr-only">{title}</caption>
                    <thead className="bg-muted"><tr>
                        <th scope="col" className="p-3">Course</th><th scope="col" className="p-3">Credit hours</th>
                        {mode === 'attempts' && <><th scope="col" className="p-3">Year / season</th><th scope="col" className="p-3">Attempt</th><th scope="col" className="p-3">Result</th><th scope="col" className="p-3">Grade</th></>}
                        {mode === 'remaining' && <><th scope="col" className="p-3">Prerequisites</th><th scope="col" className="p-3">Offering season</th></>}
                    </tr></thead>
                    <tbody>{courses.map((course) => <tr key={course.recordKey ?? course.id} className="border-t border-border">
                        <th scope="row" className="p-3 font-medium">{course.courseCode} — {course.name}</th>
                        <td className="p-3">{displayValue(course.creditHours)}</td>
                        {mode === 'attempts' && <>
                            <td className="p-3">{course.academicYear} / {displayStatus(course.season)}</td>
                            <td className="p-3">{displayStatus(course.attemptType)}</td>
                            <td className="p-3">{displayStatus(course.status)}</td>
                            <td className="p-3">{displayValue(course.grade)}</td>
                        </>}
                        {mode === 'remaining' && <>
                            <td className="p-3">{course.prerequisites == null ? 'Not available' : course.prerequisites.length ? course.prerequisites.map((item) => `${item.courseCode} — ${item.name}`).join(', ') : 'None'}</td>
                            <td className="p-3">{course.offeringSeasons?.length ? course.offeringSeasons.map(displayStatus).join(', ') : 'Not available'}</td>
                        </>}
                    </tr>)}</tbody>
                </table>
            </div>}
    </section>;
}
