import { lazy, Suspense, useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
    ArrowLeft,
    BookOpen,
    Calendar,
    CheckCircle2,
    FileText,
    GraduationCap,
    ListFilter,
    Mail,
    RotateCcw,
    School,
} from 'lucide-react';

import {
    getAcademicHistory,
    getTranscript,
} from '../api/advisingStudents.js';

import { useDirectoryResource } from '../features/advising-directory/useDirectoryResource.js';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import PageLoadingFallback from '@/components/shared/PageLoadingFallback.jsx';
import { groupRemainingCourses } from '../features/advising-directory/courseGrouping.js';

import {
    displayStatus,
    displayValue,
} from '../features/advising-directory/presentation.js';

const RegisteredCoursesSection = lazy(() =>
    import('../features/advising-directory/RegisteredCoursesSection.jsx').then((m) => ({
        default: m.RegisteredCoursesSection,
    }))
);

const CompletedCoursesSection = lazy(() =>
    import('../features/advising-directory/CompletedCoursesSection.jsx').then((m) => ({
        default: m.CompletedCoursesSection,
    }))
);

const RemainingRequirementsSection = lazy(() =>
    import('../features/advising-directory/RemainingRequirementsSection.jsx').then((m) => ({
        default: m.RemainingRequirementsSection,
    }))
);

const ElectiveChoicesSection = lazy(() =>
    import('../features/advising-directory/ElectiveChoicesSection.jsx').then((m) => ({
        default: m.ElectiveChoicesSection,
    }))
);

const Transcript = lazy(() =>
    import('../features/advising-directory/Transcript.jsx').then((m) => ({
        default: m.Transcript,
    }))
);

const loadHistory = (key, signal) => {
    const { studentId } = JSON.parse(key);

    return getAcademicHistory(studentId, {
        signal,
    });
};

const loadTranscript = (key, signal) => {
    const { studentId, year } = JSON.parse(key);

    return getTranscript(studentId, year, {
        signal,
    });
};

export function AcademicRecordsPage() {
    const { studentId = 'me' } = useParams();
    const navigate = useNavigate();

    const [params, setParams] = useSearchParams();
    const [retry, setRetry] = useState(0);

    const year = params.get('year') || '';

    const activeTab =
        params.get('tab') ||
        (year ? 'transcript' : 'registration');

    const history = useDirectoryResource(
        loadHistory,
        JSON.stringify({
            studentId,
        }),
        retry
    );

    const transcript = useDirectoryResource(
        loadTranscript,
        year && history.status === 'success'
            ? JSON.stringify({
                  studentId,
                  year,
              })
            : null,
        retry
    );

    const refresh = () =>
        setRetry((value) => value + 1);

    function select(key, value) {
        const next = new URLSearchParams(params);

        if (value) {
            next.set(key, value);
        } else {
            next.delete(key);
        }

        setParams(next);
    }

    function switchTab(tab) {
        const next = new URLSearchParams(params);
        next.set('tab', tab);
        setParams(next);
    }

    const error =
        history.error ||
        transcript.error;

    const accessDenied = [401, 403].includes(
        error?.response?.status
    );

    const student = history.value?.data;

    const remainingGroups = student?.remainingCourses
        ? groupRemainingCourses(student.remainingCourses)
        : { nonElectives: [], electives: [] };

    const registeredCount = student?.currentCourses?.length ?? 0;
    const completedCount = student?.completedCourses?.length ?? 0;
    const nonElectivesCount = remainingGroups.nonElectives.length;
    const electivesCount = remainingGroups.electives.length;
    const yearsCount = student?.availableYears?.length ?? 0;

    const showCoordinatorBackLink =
        window.location.pathname.startsWith(
            '/coordinator'
        );

    const showAdvisorBackLink =
        !showCoordinatorBackLink &&
        studentId !== 'me';

    return (
        <main className="mx-auto max-w-7xl space-y-6 p-4 text-foreground sm:p-8">
            {(showCoordinatorBackLink ||
                showAdvisorBackLink) && (
                <div>
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                            navigate(
                                showCoordinatorBackLink
                                    ? '/coordinator/students'
                                    : `/advisor/students/${encodeURIComponent(
                                          studentId
                                      )}`
                            )
                        }
                        className="h-8 gap-1.5 text-xs font-medium"
                    >
                        <ArrowLeft className="size-3.5" />
                        {showCoordinatorBackLink
                            ? 'Back to students'
                            : 'Back to student details'}
                    </Button>
                </div>
            )}

            {accessDenied ? (
                <div
                    role="alert"
                    className="space-y-3 rounded-lg border border-destructive/30 bg-destructive/10 p-6"
                >
                    <h2 className="text-lg font-semibold text-destructive">
                        Access Restricted
                    </h2>

                    <p className="text-sm">
                        {error.response.data?.error?.message ||
                            'Access denied.'}
                    </p>

                    <Button onClick={refresh}>
                        Check access again
                    </Button>
                </div>
            ) : (
                <>
                    {student && (
                        <Card className="space-y-5 p-6">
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
                                            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
                                                {displayValue(student.fullName)}
                                            </h1>
                                            <Badge variant="outline" className="font-mono text-xs font-semibold">
                                                {displayValue(student.studentNumber)}
                                            </Badge>
                                            {student.enrollmentStatus && (
                                                <Badge
                                                    variant="outline"
                                                    className={
                                                        String(student.enrollmentStatus).toLowerCase() === 'active'
                                                            ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 font-semibold'
                                                            : 'border-rose-500/30 bg-rose-500/15 text-rose-700 dark:text-rose-400 font-semibold'
                                                    }
                                                >
                                                    {displayStatus(student.enrollmentStatus)}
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

                            <div className="grid grid-cols-2 gap-3 border-t border-border/60 pt-3 text-sm sm:grid-cols-5">
                                <div className="rounded-lg bg-muted/40 p-3">
                                    <div className="text-xs text-muted-foreground">
                                        Cumulative GPA
                                    </div>

                                    <div className="text-lg font-bold text-primary">
                                        {displayValue(
                                            student.gpa
                                        )}
                                    </div>
                                </div>

                                <div className="rounded-lg bg-muted/40 p-3">
                                    <div className="text-xs text-muted-foreground">
                                        Completed Hours
                                    </div>

                                    <div className="text-lg font-bold">
                                        {displayValue(
                                            student.completedHours
                                        )}{' '}
                                        Cr
                                    </div>
                                </div>

                                <div className="rounded-lg bg-muted/40 p-3">
                                    <div className="text-xs text-muted-foreground">
                                        Current Semester
                                    </div>

                                    <div className="text-lg font-bold">
                                        Sem{' '}
                                        {displayValue(
                                            student.currentSemester
                                        )}
                                    </div>
                                </div>

                                <div className="rounded-lg bg-muted/40 p-3">
                                    <div className="text-xs text-muted-foreground">
                                        Academic Standing
                                    </div>

                                    <div className="text-sm font-semibold capitalize">
                                        {displayStatus(
                                            student.academicStanding
                                        )}
                                    </div>
                                </div>

                                <div className="col-span-2 rounded-lg bg-muted/40 p-3 sm:col-span-1">
                                    <div className="text-xs text-muted-foreground">
                                        Academic Advisor
                                    </div>

                                    <div className="truncate text-sm font-medium">
                                        {student.advisor
                                            ?.fullName ||
                                            'Unassigned'}
                                    </div>
                                </div>
                            </div>
                        </Card>
                    )}

                    {/* Section Navigation Tabs */}
                    <div className="flex flex-wrap border-b border-border gap-1 sm:gap-2">
                        <button
                            type="button"
                            onClick={() => switchTab('registration')}
                            className={`-mb-px flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-medium transition-colors ${
                                activeTab === 'registration'
                                    ? 'border-primary font-semibold text-primary'
                                    : 'border-transparent text-muted-foreground hover:text-foreground'
                            }`}
                        >
                            <Calendar className="size-4" />
                            <span>Current Registration</span>
                            {registeredCount > 0 && (
                                <span className="ml-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
                                    {registeredCount}
                                </span>
                            )}
                        </button>

                        <button
                            type="button"
                            onClick={() => switchTab('completed')}
                            className={`-mb-px flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-medium transition-colors ${
                                activeTab === 'completed'
                                    ? 'border-primary font-semibold text-primary'
                                    : 'border-transparent text-muted-foreground hover:text-foreground'
                            }`}
                        >
                            <CheckCircle2 className="size-4" />
                            <span>Completed Courses</span>
                            {completedCount > 0 && (
                                <span className="ml-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                                    {completedCount}
                                </span>
                            )}
                        </button>

                        <button
                            type="button"
                            onClick={() => switchTab('audit')}
                            className={`-mb-px flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-medium transition-colors ${
                                activeTab === 'audit'
                                    ? 'border-primary font-semibold text-primary'
                                    : 'border-transparent text-muted-foreground hover:text-foreground'
                            }`}
                        >
                            <BookOpen className="size-4" />
                            <span>Degree Audit (Core)</span>
                            {nonElectivesCount > 0 && (
                                <span className="ml-1 rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-foreground">
                                    {nonElectivesCount}
                                </span>
                            )}
                        </button>

                        <button
                            type="button"
                            onClick={() => switchTab('electives')}
                            className={`-mb-px flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-medium transition-colors ${
                                activeTab === 'electives'
                                    ? 'border-primary font-semibold text-primary'
                                    : 'border-transparent text-muted-foreground hover:text-foreground'
                            }`}
                        >
                            <ListFilter className="size-4" />
                            <span>Elective Choices</span>
                            {electivesCount > 0 && (
                                <span className="ml-1 rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-foreground">
                                    {electivesCount}
                                </span>
                            )}
                        </button>

                        <button
                            type="button"
                            onClick={() => switchTab('transcript')}
                            className={`-mb-px flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-medium transition-colors ${
                                activeTab === 'transcript'
                                    ? 'border-primary font-semibold text-primary'
                                    : 'border-transparent text-muted-foreground hover:text-foreground'
                            }`}
                        >
                            <FileText className="size-4" />
                            <span>Official Transcript</span>
                            {yearsCount > 0 && (
                                <span className="ml-1 rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-foreground">
                                    {yearsCount} yrs
                                </span>
                            )}
                        </button>
                    </div>

                    {/* Section Tab Panels */}
                    {activeTab === 'registration' && (
                        <Suspense
                            fallback={
                                <div className="rounded-xl border border-border bg-card p-12">
                                    <PageLoadingFallback />
                                </div>
                            }
                        >
                            <RegisteredCoursesSection
                                history={student}
                                loading={history.status === 'loading'}
                                error={history.status === 'error'}
                                onRetry={refresh}
                            />
                        </Suspense>
                    )}

                    {activeTab === 'completed' && (
                        <Suspense
                            fallback={
                                <div className="rounded-xl border border-border bg-card p-12">
                                    <PageLoadingFallback />
                                </div>
                            }
                        >
                            <CompletedCoursesSection
                                history={student}
                                loading={history.status === 'loading'}
                                error={history.status === 'error'}
                                onRetry={refresh}
                            />
                        </Suspense>
                    )}

                    {activeTab === 'audit' && (
                        <Suspense
                            fallback={
                                <div className="rounded-xl border border-border bg-card p-12">
                                    <PageLoadingFallback />
                                </div>
                            }
                        >
                            <RemainingRequirementsSection
                                history={student}
                                loading={history.status === 'loading'}
                                error={history.status === 'error'}
                                onRetry={refresh}
                            />
                        </Suspense>
                    )}

                    {activeTab === 'electives' && (
                        <Suspense
                            fallback={
                                <div className="rounded-xl border border-border bg-card p-12">
                                    <PageLoadingFallback />
                                </div>
                            }
                        >
                            <ElectiveChoicesSection
                                history={student}
                                loading={history.status === 'loading'}
                                error={history.status === 'error'}
                                onRetry={refresh}
                            />
                        </Suspense>
                    )}

                    {activeTab === 'transcript' && (
                        <Suspense
                            fallback={
                                <div className="rounded-xl border border-border bg-card p-12">
                                    <PageLoadingFallback />
                                </div>
                            }
                        >
                            {history.status === 'success' && (
                                <Transcript
                                    key={`${studentId}-${year}`}
                                    studentId={studentId}
                                    availableYears={student?.availableYears ?? []}
                                    selectedYear={year}
                                    onSelectYear={(value) => select('year', value)}
                                    transcript={transcript.value?.data}
                                    loading={transcript.status === 'loading'}
                                    error={transcript.status === 'error'}
                                    onRetry={refresh}
                                />
                            )}
                        </Suspense>
                    )}
                </>
            )}
        </main>
    );
}