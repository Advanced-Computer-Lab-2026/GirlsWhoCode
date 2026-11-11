import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, AlertTriangle, GraduationCap, Mail, School } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button-variants.js';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { displayAdvisor, displayBlockingStep, displayStatus, displayValue, displayUpdatedAt } from './presentation.js';
import { AdvisingDetailsSkeleton } from './DirectorySkeletons.jsx';
import { useAuth } from '../../context/useAuth';
import { useEffect, useState } from 'react';
import { getAdvisingCreditHours } from '../../api/studentFeatures.js';
import { useAcademicTerms } from '../student-scheduling/useAcademicTerms.js';
export function AdvisingStudentSummary({
    student,
    onBack,
    loading = false,
    error = false,
    onRetry,
}) {
    const user = useAuth()?.user;

    const { terms } = useAcademicTerms();

const [creditHoursSummary, setCreditHoursSummary] = useState(null);
const [creditHoursLoading, setCreditHoursLoading] = useState(true);

useEffect(() => {
  if (!student?.id || !terms.length) {
    setCreditHoursSummary(null);
    setCreditHoursLoading(false);
    return;
  }

  const controller = new AbortController();

  async function loadCreditHours() {
    setCreditHoursLoading(true);
    setCreditHoursSummary(null);

    try {
      const results = await Promise.allSettled(
        terms.map((term) =>
          getAdvisingCreditHours(student.id, term._id, {
            signal: controller.signal,
          })
        )
      );

      if (controller.signal.aborted) return;

      const draftSummaries = results
        .filter(
          (result) =>
            result.status === 'fulfilled' &&
            result.value?.scheduleState === 'DRAFT'
        )
        .map((result) => result.value);

      // Do not guess which term to display if multiple drafts exist.
      setCreditHoursSummary(
        draftSummaries.length === 1 ? draftSummaries[0] : null
      );
    } finally {
      if (!controller.signal.aborted) {
        setCreditHoursLoading(false);
      }
    }
  }

  loadCreditHours().catch(() => {
    if (!controller.signal.aborted) {
      setCreditHoursSummary(null);
      setCreditHoursLoading(false);
    }
  });

  return () => controller.abort();
}, [student?.id, terms]);

    return (
        <section className="space-y-6" aria-label="Advising-student details">
            <div>
                <Button type="button" variant="outline" size="sm" onClick={onBack} disabled={!onBack} className="h-8 gap-1.5 text-xs font-medium">
                    <ArrowLeft className="size-3.5" />
                    Back to student directory
                </Button>
            </div>

            {loading ? (
                <AdvisingDetailsSkeleton />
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
                    <Card className="p-6">
                        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                            <div className="flex items-center gap-4">
                                <div className="flex size-14 shrink-0 items-center justify-center rounded-xl border border-primary/20 bg-primary/10 text-primary font-bold text-lg shadow-xs">
                                    {student.fullName
                                        ? student.fullName
                                              .split(' ')
                                              .filter(Boolean)
                                              .slice(0, 2)
                                              .map((part) => part[0])
                                              .join('')
                                              .toUpperCase()
                                        : <GraduationCap className="size-6" />}
                                </div>
                                <div className="space-y-1">
                                    <div className="flex flex-wrap items-center gap-2.5">
                                        <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
                                            {displayValue(student.fullName)}
                                        </h2>
                                        <Badge variant="outline" className="font-mono text-xs font-semibold">
                                            {displayValue(student.studentNumber)}
                                        </Badge>
                                        {String(student.enrollmentStatus || '').toLowerCase() === 'active' ? (
                                            <Badge variant="outline" className="border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 font-semibold">
                                                Active
                                            </Badge>
                                        ) : (
                                            <Badge variant="outline" className="border-rose-500/30 bg-rose-500/15 text-rose-700 dark:text-rose-400 font-semibold">
                                                Inactive
                                            </Badge>
                                        )}
                                    </div>
                                    <div className="flex items-center gap-1.5 text-sm text-muted-foreground font-mono">
                                        <Mail className="size-3.5 text-muted-foreground/80 shrink-0" />
                                        <span>{displayValue(student.gucEmail)}</span>
                                    </div>
                                </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-3 sm:self-center">
                                <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/40 px-3.5 py-2 text-sm">
                                    <School className="size-4 text-muted-foreground shrink-0" />
                                    <div>
                                        <span className="block text-[10px] uppercase font-semibold text-muted-foreground leading-none">Faculty</span>
                                        <span className="font-semibold text-foreground">{displayValue(student.faculty)}</span>
                                    </div>
                                </div>
                                <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/40 px-3.5 py-2 text-sm">
                                    <GraduationCap className="size-4 text-muted-foreground shrink-0" />
                                    <div>
                                        <span className="block text-[10px] uppercase font-semibold text-muted-foreground leading-none">Major</span>
                                        <span className="font-semibold text-foreground">{displayValue(student.major)}</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </Card>

                    {/* ── Details Grid (Two Cards: Academic vs Workflow) ── */}
                    <div className="grid gap-6 md:grid-cols-2">
                        {/* Card 1: Academic Standing & Status */}
                        <Card className="p-5 space-y-4">
                            <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground border-b border-border pb-2">
                                Academic Standing & Registration
                            </h3>

                            <dl className="grid grid-cols-2 gap-4 text-sm">

                                

<div>
  <dt className="text-xs text-muted-foreground">
    Available credit hours
  </dt>

  <dd className="font-semibold text-foreground">
    {creditHoursLoading
      ? 'Loading...'
      : creditHoursSummary
        ? `${creditHoursSummary.remainingHours} hours`
        : 'Unavailable'}
  </dd>

  {student.creditHourAllowance?.probation && (
    <p className="text-xs text-muted-foreground">
      25% probation reduction · No increase allowed
    </p>
  )}
</div>

<div>
  <dt className="text-xs text-muted-foreground">
    Bachelor-project eligibility
  </dt>

  <dd className="font-semibold text-foreground">
    {student.bachelorProjectEligibility?.eligible == null
      ? 'Cannot determine'
      : student.bachelorProjectEligibility.eligible
        ? 'Eligible'
        : 'Not eligible'}
  </dd>

  <p className="text-xs text-muted-foreground">
    {student.bachelorProjectEligibility?.reason}
  </p>
</div>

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
                                    <dd className="font-semibold text-emerald-600 dark:text-emerald-400 capitalize">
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
                        </Card>

                        {/* Card 2: Advising Workflow & Requests */}
                        <Card className="p-5 space-y-4">
                            <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground border-b border-border pb-2">
                                Advising Workflow & Requests
                            </h3>

                            <dl className="grid grid-cols-2 gap-4 text-sm">
                                <div>
                                    <dt className="text-xs text-muted-foreground">Schedule Workflow Status</dt>
                                    <dd className="font-semibold text-primary mt-0.5">{displayStatus(student.workflowStatus)}</dd>
                                </div>

                                <div>
                                    <dt className="text-xs text-muted-foreground">Blocking Step</dt>
                                    <dd className="font-medium text-foreground mt-0.5">
                                        {student.blockingStep === null || !student.blockingStep || student.blockingStep === 'none' ? (
                                            <Badge variant="outline" className="border-border bg-muted/60 text-muted-foreground font-medium">
                                                None
                                            </Badge>
                                        ) : (
                                            <Badge variant="outline" className="gap-1 border-amber-500/30 bg-amber-500/15 text-amber-700 dark:text-amber-400 font-medium whitespace-nowrap">
                                                <AlertTriangle className="size-3 shrink-0" />
                                                {displayBlockingStep(student.blockingStep)}
                                            </Badge>
                                        )}
                                    </dd>
                                </div>

                                <div>
                                    <dt className="text-xs text-muted-foreground">Advising Reason</dt>
                                    <dd className="font-semibold text-foreground mt-0.5">{displayStatus(student.advisingReason)}</dd>
                                </div>

                                <div>
                                    <dt className="text-xs text-muted-foreground">Last Workflow Update (Cairo Time)</dt>
                                    <dd className="text-xs text-muted-foreground mt-0.5">{displayUpdatedAt(student.workflowLastUpdatedAt)}</dd>
                                </div>
                            </dl>
                        </Card>
                    </div>

                    {user?.role === 'ADVISOR' && (
                        <div className="flex">
                            <Link
                                to={`/advisor/students/${encodeURIComponent(student.id)}/extra-hours/new`}
                                className={buttonVariants({ size: 'lg', className: 'w-full sm:w-auto px-4' })}
                                style={{ '--primary': '#911b25', '--primary-foreground': '#fff', '--ring': '#911b25' }}
                            >
                                Request Extra Hours
                                <ArrowRight className="size-4" aria-hidden="true" />
                            </Link>
                        </div>
                    )}
                    {/* ── Student Actions: Academic Records, Schedule Review, Mandatory Courses & Graduation Plan ── */}
                    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                        <Card className="border-primary/20 bg-primary/5 p-5 space-y-3 flex flex-col justify-between">
                            <div className="space-y-1">
                                <h3 className="text-base font-semibold text-foreground">
                                    Academic Records & Degree Audit
                                </h3>
                                <p className="text-sm text-muted-foreground">
                                    Inspect completed courses, term history, remaining degree requirements, and download official PDF transcripts.
                                </p>
                            </div>
                            <div>
                                <Link
                                    to={`/advisor/students/${encodeURIComponent(student.id)}/academic-records`}
                                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-xs hover:bg-primary/90 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring whitespace-nowrap"
                                >
                                    View Academic Records
                                    <ArrowRight className="size-4" />
                                </Link>
                            </div>
                        </Card>

                        <Card className="p-5 space-y-3 flex flex-col justify-between">
                            <div className="space-y-1">
                                <h3 className="text-base font-semibold text-foreground">
                                    Student Schedule & Preferences
                                </h3>
                                <p className="text-sm text-muted-foreground">
                                    Review the student's schedule calendar and submitted scheduling preferences.
                                </p>
                            </div>
                            <div>
                                <Link
                                    to={`/advisor/students/${encodeURIComponent(student.id)}/scheduling-review`}
                                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-border bg-background px-4 py-2 text-sm font-semibold text-foreground hover:bg-muted transition-all whitespace-nowrap"
                                >
                                    Open Schedule & Preferences
                                    <ArrowRight className="size-4" />
                                </Link>
                            </div>
                        </Card>

                        <Card className="p-5 space-y-3 flex flex-col justify-between">
                            <div className="space-y-1">
                                <h3 className="text-base font-semibold text-foreground">
                                    Mandatory Courses
                                </h3>
                                <p className="text-sm text-muted-foreground">
                                    Review failed and unattended courses that remain mandatory for this student.
                                </p>
                            </div>
                            <div>
                                <Link
                                    to={`/advisor/students/${encodeURIComponent(student.id)}/mandatory-courses`}
                                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-border bg-background px-4 py-2 text-sm font-semibold text-foreground hover:bg-muted transition-all whitespace-nowrap"
                                >
                                    View Mandatory Courses
                                    <ArrowRight className="size-4" />
                                </Link>
                            </div>
                        </Card>

                        <Card className="p-5 space-y-3 flex flex-col justify-between border-amber-500/20 bg-amber-500/5">
                            <div className="space-y-1">
                                <div className="flex items-center justify-between">
                                    <h3 className="text-base font-semibold text-foreground">
                                        Graduation Plan
                                    </h3>
                                </div>
                                <p className="text-sm text-muted-foreground">
                                    Create and manage course assignments for upcoming terms, save private drafts, and finalize the graduation plan.
                                </p>
                            </div>
                            <div>
                                <Link
                                    to={`/advisor/students/${encodeURIComponent(student.id)}/graduation-plan`} state={{ from: `/advisor/students/${encodeURIComponent(student.id)}` }}
                                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-amber-500/40 bg-background px-4 py-2 text-sm font-semibold text-foreground hover:bg-amber-500/10 hover:text-amber-800 dark:hover:text-amber-300 transition-all whitespace-nowrap"
                                >
                                    Manage Graduation Plan
                                    <ArrowRight className="size-4" />
                                </Link>
                            </div>
                        </Card>
                    </div>
                </div>
            )}
        </section>
    );
}
