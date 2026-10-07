import { Button } from '@/components/ui/button';

// ─── helpers ──────────────────────────────────────────────────────────────────
function val(v) {
    return v === null || v === undefined || v === '' ? 'Not available' : String(v);
}

function statusLabel(s) {
    if (!s) return 'Not available';
    return s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, ' ');
}

function termLabel(term) {
    if (!term) return 'Not available';
    return `${term.academicYear} ${term.season.charAt(0) + term.season.slice(1).toLowerCase()}`;
}

// ─── sub-components ───────────────────────────────────────────────────────────
function SectionHeading({ children }) {
    return <h3 className="text-lg font-semibold mt-6 mb-3 border-b border-border pb-1">{children}</h3>;
}

function CourseRow({ course }) {
    return (
        <tr className="border-b border-border last:border-0">
            <td className="py-2 pr-4 font-mono text-sm">{val(course.courseCode)}</td>
            <td className="py-2 pr-4 text-sm">{val(course.name)}</td>
            <td className="py-2 pr-4 text-sm text-center">{val(course.creditHours)}</td>
            <td className="py-2 pr-4 text-sm">{statusLabel(course.courseType?.toLowerCase())}</td>
        </tr>
    );
}

function CompletedRow({ course }) {
    return (
        <tr className="border-b border-border last:border-0">
            <td className="py-2 pr-4 font-mono text-sm">{val(course.courseCode)}</td>
            <td className="py-2 pr-4 text-sm">{val(course.name)}</td>
            <td className="py-2 pr-4 text-sm text-center">{val(course.creditHours)}</td>
            <td className="py-2 pr-4 text-sm text-center">{val(course.grade)}</td>
            <td className="py-2 text-sm text-muted-foreground">{termLabel(course.term)}</td>
        </tr>
    );
}

function RemainingRow({ course }) {
    const prereqs = course.prerequisites?.length
        ? course.prerequisites.map((p) => p.courseCode).join(', ')
        : 'None';
    const seasons = course.offeringSeasons?.length
        ? course.offeringSeasons.map((s) => s.charAt(0) + s.slice(1).toLowerCase()).join(', ')
        : 'Not available';
    return (
        <tr className="border-b border-border last:border-0">
            <td className="py-2 pr-4 font-mono text-sm">{val(course.courseCode)}</td>
            <td className="py-2 pr-4 text-sm">{val(course.name)}</td>
            <td className="py-2 pr-4 text-sm text-center">{val(course.creditHours)}</td>
            <td className="py-2 pr-4 text-sm text-muted-foreground">{prereqs}</td>
            <td className="py-2 text-sm text-muted-foreground">{seasons}</td>
        </tr>
    );
}

function CourseTable({ caption, columns, children, empty }) {
    return (
        <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
                <caption className="sr-only">{caption}</caption>
                <thead>
                    <tr className="border-b border-border text-muted-foreground">
                        {columns.map((col) => (
                            <th key={col} scope="col" className="pb-2 pr-4 font-medium">{col}</th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {empty ? (
                        <tr><td colSpan={columns.length} className="py-4 text-muted-foreground">{empty}</td></tr>
                    ) : children}
                </tbody>
            </table>
        </div>
    );
}

// ─── main component ───────────────────────────────────────────────────────────
export function AcademicHistory({ history, loading, error, onRetry }) {
    if (loading) return <p role="status" className="text-muted-foreground">Loading academic history…</p>;
    if (error) return (
        <div role="alert" className="space-y-2">
            <p className="text-destructive">Unable to load academic history.</p>
            {onRetry && <Button type="button" variant="outline" onClick={onRetry}>Try again</Button>}
        </div>
    );
    if (!history) return null;

    return (
        <section aria-label="Academic history" className="space-y-2 mt-6">
            <h2 className="text-xl font-semibold">Academic History</h2>

            {/* Summary strip */}
            <dl className="grid gap-3 sm:grid-cols-3 text-sm">
                {[
                    ['Major', val(history.major)],
                    ['GPA', val(history.gpa)],
                    ['Completed hours', val(history.completedHours)],
                    ['Current semester', val(history.currentSemester)],
                    ['Academic standing', statusLabel(history.academicStanding)],
                    ['Advisor', history.advisor ? history.advisor.fullName : 'Unassigned'],
                ].map(([label, value]) => (
                    <div key={label}>
                        <dt className="text-muted-foreground">{label}</dt>
                        <dd className="font-medium">{value}</dd>
                    </div>
                ))}
            </dl>

            {/* Completed courses */}
            <SectionHeading>Completed courses ({history.completedCourses?.length ?? 0})</SectionHeading>
            <CourseTable
                caption="Completed courses"
                columns={['Code', 'Name', 'Credits', 'Grade', 'Term']}
                empty={!history.completedCourses?.length ? 'No completed courses on record.' : null}
            >
                {history.completedCourses?.map((c, i) => <CompletedRow key={`${c.courseCode}-${i}`} course={c} />)}
            </CourseTable>

            {/* Current courses */}
            <SectionHeading>Currently registered courses</SectionHeading>
            {history.currentCoursesNote
                ? <p className="text-sm text-muted-foreground">{history.currentCoursesNote}</p>
                : !history.currentCourses?.length
                    ? <p className="text-sm text-muted-foreground">No current courses.</p>
                    : (
                        <CourseTable caption="Current courses" columns={['Code', 'Name', 'Credits', 'Type']}>
                            {history.currentCourses.map((c) => <CourseRow key={c.courseCode} course={c} />)}
                        </CourseTable>
                    )
            }

            {/* Remaining courses */}
            <SectionHeading>Remaining courses ({history.remainingCourses?.length ?? 0})</SectionHeading>
            <CourseTable
                caption="Remaining courses"
                columns={['Code', 'Name', 'Credits', 'Prerequisites', 'Offered in']}
                empty={!history.remainingCourses?.length ? 'No remaining courses found.' : null}
            >
                {history.remainingCourses?.map((c) => <RemainingRow key={c.courseCode} course={c} />)}
            </CourseTable>
        </section>
    );
}
