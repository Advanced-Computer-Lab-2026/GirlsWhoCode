import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { displayAdvisor, displayStatus, displayValue, displayUpdatedAt } from './presentation.js';

export function AdvisingStudentSummary({
    student,
    onBack,
    loading = false,
    error = false,
    onRetry,
}) {
    return (
        <section className="space-y-6" aria-label="Advising-student details">
            <Button type="button" variant="outline" onClick={onBack} disabled={!onBack}>
                ← Back to students
            </Button>

            {/* ── Summary panel ── */}
            {loading ? (
                <p role="status">Loading student details…</p>
            ) : error ? (
                <div role="alert" className="space-y-2">
                    <p>Unable to load student details.</p>
                    {onRetry && <Button type="button" onClick={onRetry}>Try again</Button>}
                </div>
            ) : !student ? (
                <p role="status">Student details are not available.</p>
            ) : (
                <>
                    <div className="space-y-1">
                        <h2 className="text-xl font-semibold">{displayValue(student.fullName)}</h2>
                        <p className="text-sm text-muted-foreground">ID: {displayValue(student.studentNumber)}</p>
                    </div>

                    <dl className="grid gap-4 rounded-lg border border-border bg-card p-6 sm:grid-cols-2">
                        {[
                            ['Student number', displayValue(student.studentNumber)],
                            ['GUC email', displayValue(student.gucEmail)],
                            ['Major', displayValue(student.major)],
                            ['Faculty', displayValue(student.faculty)],
                            ['Current semester', displayValue(student.currentSemester)],
                            ['Academic standing', displayStatus(student.academicStanding)],
                            ['GPA', displayValue(student.gpa)],
                            ['Completed hours', displayValue(student.completedHours)],
                            ['Advisor', displayAdvisor(student)],
                            ['Enrollment status', displayStatus(student.enrollmentStatus)],
                            ['Advising reason', displayStatus(student.advisingReason)],
                            ['Schedule status', displayStatus(student.workflowStatus)],
                            ['Blocking step', student.blockingStep === null ? 'None' : displayValue(student.blockingStep)],
                            ['Last updated', displayUpdatedAt(student.workflowLastUpdatedAt)],
                        ].map(([label, value]) => (
                            <div key={label}>
                                <dt className="text-sm text-muted-foreground">{label}</dt>
                                <dd className="text-sm font-medium">{value}</dd>
                            </div>
                        ))}
                    </dl>

                    {/* ── Academic Records Action (Req 54–56) ── */}
                    <div className="rounded-lg border border-border bg-muted/40 p-5 space-y-3">
                        <div>
                            <h3 className="text-base font-semibold">Academic Records & Transcript</h3>
                            <p className="text-sm text-muted-foreground mt-1">
                                View completed course history, current registered courses by term, remaining curriculum requirements, and download the official academic transcript PDF.
                            </p>
                        </div>
                        <div className="pt-1">
                            <Link
                                to={`/advisor/students/${encodeURIComponent(student.id)}/academic-records`}
                                className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                                View Academic Records & Transcript →
                            </Link>
                        </div>
                    </div>
                </>
            )}
        </section>
    );
}
