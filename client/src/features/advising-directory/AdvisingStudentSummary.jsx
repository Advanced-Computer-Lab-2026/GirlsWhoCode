import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { displayAdvisor, displayBlockingStep, displayStatus, displayValue, displayUpdatedAt } from './presentation.js';
import PageLoadingFallback from '@/components/shared/PageLoadingFallback.jsx';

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
                <Button type="button" variant="outline" size="sm" onClick={onBack} disabled={!onBack} className="h-8 gap-1.5 text-xs font-medium">
                    <ArrowLeft className="size-3.5" />
                    Back to student roster
                </Button>
            </div>

            {loading ? (
                <div className="rounded-xl border border-border bg-card p-12">
                    <PageLoadingFallback />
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
                                    <dd className="font-semibold text-emerald-600 dark:text-emerald-400">
                                        {displayStatus(student.academicStanding)}
                                    </dd>
                                </div>
                                <div>
                                    <dt className="text-xs text-muted-foreground">Enrollment Status</dt>
                                    <dd className="font-medium text-foreground">{displayStatus(student.enrollmentStatus)}</dd>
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
                                    <dd className="font-semibold text-foreground">{displayStatus(student.advisingReason)}</dd>
                                </div>
                                <div>
                                    <dt className="text-xs text-muted-foreground">Schedule Workflow Status</dt>
                                    <dd className="font-semibold text-primary">{displayStatus(student.workflowStatus)}</dd>
                                </div>
                                <div>
                                    <dt className="text-xs text-muted-foreground">Blocking Hold / Step</dt>
                                    <dd className="font-medium text-foreground mt-0.5">
                                        {student.blockingStep === null || !student.blockingStep || student.blockingStep === 'none' ? (
                                            <span className="text-muted-foreground">—</span>
                                        ) : (
                                            <span className="inline-flex items-center rounded-md border border-amber-500/30 bg-amber-500/15 px-2.5 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-400 whitespace-nowrap">
                                                {displayBlockingStep(student.blockingStep)}
                                            </span>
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

                    {/* ── Student Actions: Academic Records & Schedule Review ── */}
                    <div className="grid gap-4 md:grid-cols-2">
                        <div className="rounded-xl border border-primary/20 bg-primary/5 p-5 space-y-3 flex flex-col justify-between">
                            <div className="space-y-1">
                                <h3 className="text-base font-semibold text-foreground">Academic Records & Degree Audit</h3>
                                <p className="text-sm text-muted-foreground">
                                    Inspect completed courses, term history, remaining degree requirements, and download official PDF transcripts.
                                </p>
                            </div>
                            <div>
                                <Link
                                    to={`/advisor/students/${encodeURIComponent(student.id)}/academic-records`}
                                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-xs hover:bg-primary/90 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring whitespace-nowrap"
                                >
                                    View Academic Records & Transcript
                                    <ArrowRight className="size-4" />
                                </Link>
                            </div>
                        </div>

                        <div className="rounded-xl border border-border bg-card p-5 space-y-3 flex flex-col justify-between">
                            <div className="space-y-1">
                                <h3 className="text-base font-semibold text-foreground">Student Schedule & Preferences</h3>
                                <p className="text-sm text-muted-foreground">
                                    Review the student's current schedule calendar, submitted scheduling preferences, and mandatory courses.
                                </p>
                            </div>
                            <div>
                                <Link
                                    to={`/advisor/students/${encodeURIComponent(student.id)}/scheduling-review`}
                                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-border bg-background px-4 py-2 text-sm font-semibold text-foreground hover:bg-muted transition-all whitespace-nowrap"
                                >
                                    Open Schedule & Preferences Review
                                    <ArrowRight className="size-4" />
                                </Link>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </section>
    );
}
