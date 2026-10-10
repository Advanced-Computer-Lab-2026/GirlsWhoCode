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
            <div>
                <Button type="button" variant="outline" size="sm" onClick={onBack} disabled={!onBack}>
                    ← Back to student roster
                </Button>
            </div>

            {loading ? (
                <div className="rounded-xl border border-border bg-card p-12 text-center text-sm text-muted-foreground">
                    Loading student advising profile…
                </div>
            ) : error ? (
                <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/10 p-6 space-y-3">
                    <p className="text-sm font-medium text-destructive">Unable to load student advising details.</p>
                    {onRetry && <Button type="button" size="sm" onClick={onRetry}>Try again</Button>}
                </div>
            ) : !student ? (
                <div className="rounded-xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
                    Student details are not available.
                </div>
            ) : (
                <div className="space-y-6">
                    {/* ── Student Header Card ── */}
                    <div className="rounded-xl border border-border bg-card p-6 shadow-xs space-y-4">
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                            <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                    <h2 className="text-2xl font-bold tracking-tight">{displayValue(student.fullName)}</h2>
                                    <span className="rounded-md bg-primary/10 px-2.5 py-0.5 font-mono text-xs font-semibold text-primary">
                                        {displayValue(student.studentNumber)}
                                    </span>
                                </div>
                                <p className="text-sm text-muted-foreground font-mono">{displayValue(student.gucEmail)}</p>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                                <span className="rounded-full border border-border bg-muted px-3 py-1 text-xs font-medium">
                                    Faculty: {displayValue(student.faculty)}
                                </span>
                                <span className="rounded-full border border-border bg-muted px-3 py-1 text-xs font-medium">
                                    Major: {displayValue(student.major)}
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* ── Details Grid (Two Cards: Academic vs Workflow) ── */}
                    <div className="grid gap-6 md:grid-cols-2">
                        {/* Card 1: Academic Standing & Status */}
                        <div className="rounded-xl border border-border bg-card p-5 shadow-xs space-y-4">
                            <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground border-b border-border pb-2">
                                Academic Standing & Registration
                            </h3>

                            <dl className="grid grid-cols-2 gap-4 text-sm">
                                <div>
                                    <dt className="text-xs text-muted-foreground">Current Semester</dt>
                                    <dd className="font-semibold text-foreground">Semester {displayValue(student.currentSemester)}</dd>
                                </div>

                                <div>
                                    <dt className="text-xs text-muted-foreground">Cumulative GPA</dt>
                                    <dd className="font-semibold text-primary">{displayValue(student.gpa)}</dd>
                                </div>

                                <div>
                                    <dt className="text-xs text-muted-foreground">Completed Hours</dt>
                                    <dd className="font-semibold text-foreground">{displayValue(student.completedHours)} Cr. Hrs</dd>
                                </div>

                                <div>
                                    <dt className="text-xs text-muted-foreground">Academic Standing</dt>
                                    <dd className="font-semibold text-foreground capitalize">
                                        {displayStatus(student.academicStanding)}
                                    </dd>
                                </div>

                                <div>
                                    <dt className="text-xs text-muted-foreground">Enrollment Status</dt>
                                    <dd className="font-medium text-foreground capitalize">{displayStatus(student.enrollmentStatus)}</dd>
                                </div>

                                <div>
                                    <dt className="text-xs text-muted-foreground">Assigned Advisor</dt>
                                    <dd className="font-medium text-foreground">{displayAdvisor(student)}</dd>
                                </div>
                            </dl>
                        </div>

                        {/* Card 2: Advising Workflow & Hold */}
                        <div className="rounded-xl border border-border bg-card p-5 shadow-xs space-y-4">
                            <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground border-b border-border pb-2">
                                Advising Workflow & Requests
                            </h3>

                            <dl className="grid grid-cols-2 gap-4 text-sm">
                                <div className="col-span-2">
                                    <dt className="text-xs text-muted-foreground">Advising Reason</dt>
                                    <dd className="font-semibold text-foreground capitalize">{displayStatus(student.advisingReason)}</dd>
                                </div>

                                <div>
                                    <dt className="text-xs text-muted-foreground">Schedule Workflow Status</dt>
                                    <dd className="font-semibold text-primary capitalize">{displayStatus(student.workflowStatus)}</dd>
                                </div>

                                <div>
                                    <dt className="text-xs text-muted-foreground">Blocking Hold / Step</dt>
                                    <dd className="font-medium text-foreground">
                                        {student.blockingStep === null ? (
                                            <span className="text-muted-foreground">None</span>
                                        ) : (
                                            <span className="text-destructive font-semibold">{displayValue(student.blockingStep)}</span>
                                        )}
                                    </dd>
                                </div>

                                <div className="col-span-2">
                                    <dt className="text-xs text-muted-foreground">Last Workflow Update (Cairo Time)</dt>
                                    <dd className="text-xs text-muted-foreground">{displayUpdatedAt(student.workflowLastUpdatedAt)}</dd>
                                </div>
                            </dl>
                        </div>
                    </div>

                    {/* ── Student Actions ── */}
                    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                        <div className="rounded-xl border border-border bg-card p-5 space-y-4 flex flex-col justify-between">
                            <div className="space-y-1">
                                <h3 className="text-base font-semibold text-foreground">
                                    Academic Records & Degree Audit
                                </h3>
                                <p className="text-sm text-muted-foreground">
                                    Review completed courses, term history, degree requirements, and transcripts.
                                </p>
                            </div>

                            <Link
                                to={`/advisor/students/${encodeURIComponent(student.id)}/academic-records`}
                                className="inline-flex w-full items-center justify-center rounded-lg border border-border bg-background px-4 py-2 text-sm font-semibold text-foreground transition-all hover:bg-muted"
                            >
                                View Academic Records
                            </Link>
                        </div>

                        <div className="rounded-xl border border-border bg-card p-5 space-y-4 flex flex-col justify-between">
                            <div className="space-y-1">
                                <h3 className="text-base font-semibold text-foreground">
                                    Student Schedule & Preferences
                                </h3>
                                <p className="text-sm text-muted-foreground">
                                    Review the student's schedule and submitted scheduling preferences.
                                </p>
                            </div>

                            <Link
                                to={`/advisor/students/${encodeURIComponent(student.id)}/scheduling-review`}
                                className="inline-flex w-full items-center justify-center rounded-lg border border-border bg-background px-4 py-2 text-sm font-semibold text-foreground transition-all hover:bg-muted"
                            >
                                Review Scheduling
                            </Link>
                        </div>

                        <div className="rounded-xl border border-border bg-card p-5 space-y-4 flex flex-col justify-between">
                            <div className="space-y-1">
                                <h3 className="text-base font-semibold text-foreground">
                                    Mandatory Courses
                                </h3>
                                <p className="text-sm text-muted-foreground">
                                    Review failed and unattended courses that remain mandatory for this student.
                                </p>
                            </div>

                            <Link
                                to={`/advisor/students/${encodeURIComponent(student.id)}/mandatory-courses`}
                                className="inline-flex w-full items-center justify-center rounded-lg border border-border bg-background px-4 py-2 text-sm font-semibold text-foreground transition-all hover:bg-muted"
                            >
                                View Mandatory Courses
                            </Link>
                        </div>
                    </div>
                </div>
            )}
        </section>
    );
}