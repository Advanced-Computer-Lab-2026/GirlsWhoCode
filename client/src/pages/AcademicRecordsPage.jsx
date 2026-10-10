import { lazy, Suspense, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, BookOpen, FileText, RotateCcw } from 'lucide-react';

import {
    getAcademicHistory,
    getTranscript,
} from '../api/advisingStudents.js';

import { useDirectoryResource } from '../features/advising-directory/useDirectoryResource.js';
import { Button } from '@/components/ui/button';
import PageLoadingFallback from '@/components/shared/PageLoadingFallback.jsx';

import {
    displayStatus,
    displayValue,
} from '../features/advising-directory/presentation.js';

const AcademicHistory = lazy(() =>
    import('../features/advising-directory/AcademicHistory.jsx').then((m) => ({
        default: m.AcademicHistory,
    }))
);

const Transcript = lazy(() =>
    import('../features/advising-directory/Transcript.jsx').then((m) => ({
        default: m.Transcript,
    }))
);

const loadHistory = (key, signal) => {
    const { studentId, termId } = JSON.parse(key);

    return getAcademicHistory(studentId, {
        termId: termId || undefined,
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

    const [params, setParams] = useSearchParams();
    const [retry, setRetry] = useState(0);

    const termId = params.get('termId') || '';
    const year = params.get('year') || '';

    const activeTab =
        params.get('tab') ||
        (year ? 'transcript' : 'audit');

    const history = useDirectoryResource(
        loadHistory,
        JSON.stringify({
            studentId,
            termId,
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
                    {showCoordinatorBackLink ? (
                        <Button
                            variant="outline"
                            size="sm"
                            asChild
                            className="h-8 gap-1.5 text-xs font-medium"
                        >
                            <Link to="/coordinator/students">
                                <ArrowLeft className="size-3.5" />
                                Back to students
                            </Link>
                        </Button>
                    ) : (
                        <Button
                            variant="outline"
                            size="sm"
                            asChild
                            className="h-8 gap-1.5 text-xs font-medium"
                        >
                            <Link
                                to={`/advisor/students/${encodeURIComponent(
                                    studentId
                                )}`}
                            >
                                <ArrowLeft className="size-3.5" />
                                Back to student details
                            </Link>
                        </Button>
                    )}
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
                        <div className="space-y-5 rounded-xl border border-border bg-card p-6 shadow-xs">
                            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                <div className="space-y-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <h1 className="text-2xl font-bold tracking-tight">
                                            {displayValue(
                                                student.fullName
                                            )}
                                        </h1>

                                        <span className="rounded-md bg-primary/10 px-2.5 py-0.5 font-mono text-xs font-semibold text-primary">
                                            {displayValue(
                                                student.studentNumber
                                            )}
                                        </span>
                                    </div>

                                    <p className="text-sm text-muted-foreground">
                                        {displayValue(
                                            student.gucEmail
                                        )}
                                    </p>
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="rounded-full border border-border bg-muted px-3 py-1 text-xs font-medium">
                                        Faculty:{' '}
                                        {displayValue(
                                            student.faculty
                                        )}
                                    </span>

                                    <span className="rounded-full border border-border bg-muted px-3 py-1 text-xs font-medium">
                                        Major:{' '}
                                        {displayValue(
                                            student.major
                                        )}
                                    </span>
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
                        </div>
                    )}

                    <div className="flex border-b border-border">
                        <button
                            type="button"
                            onClick={() =>
                                switchTab('audit')
                            }
                            className={`-mb-px flex items-center gap-2 border-b-2 px-5 py-3 text-sm font-medium transition-colors ${
                                activeTab === 'audit'
                                    ? 'border-primary font-semibold text-primary'
                                    : 'border-transparent text-muted-foreground hover:text-foreground'
                            }`}
                        >
                            <BookOpen className="size-4" />
                            <span>
                                Degree Audit & Course
                                History
                            </span>
                        </button>

                        <button
                            type="button"
                            onClick={() =>
                                switchTab(
                                    'transcript'
                                )
                            }
                            className={`-mb-px flex items-center gap-2 border-b-2 px-5 py-3 text-sm font-medium transition-colors ${
                                activeTab ===
                                'transcript'
                                    ? 'border-primary font-semibold text-primary'
                                    : 'border-transparent text-muted-foreground hover:text-foreground'
                            }`}
                        >
                            <FileText className="size-4" />
                            <span>
                                Official Academic
                                Transcript
                            </span>

                            {student?.availableYears
                                ?.length > 0 && (
                                <span className="ml-1.5 rounded-full bg-muted px-2 py-0.5 text-xs font-medium">
                                    {
                                        student
                                            .availableYears
                                            .length
                                    }{' '}
                                    yrs
                                </span>
                            )}
                        </button>
                    </div>

                    {activeTab === 'audit' && (
                        <div className="space-y-6">
                            {student && (
                                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4 shadow-xs">
                                    <div className="flex flex-wrap items-center gap-3">
                                        <label
                                            htmlFor="academicTerm"
                                            className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
                                        >
                                            Inspect Registration
                                            Term:
                                        </label>

                                        <select
                                            id="academicTerm"
                                            className="h-9 rounded-md border border-border bg-background px-3 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                            value={
                                                termId
                                            }
                                            onChange={(
                                                event
                                            ) =>
                                                select(
                                                    'termId',
                                                    event
                                                        .target
                                                        .value
                                                )
                                            }
                                        >
                                            <option value="">
                                                Select a term to
                                                view
                                                schedule…
                                            </option>

                                            {student.availableTerms?.map(
                                                (
                                                    term
                                                ) => (
                                                    <option
                                                        key={
                                                            term.id
                                                        }
                                                        value={
                                                            term.id
                                                        }
                                                    >
                                                        {
                                                            term.academicYear
                                                        }{' '}
                                                        —{' '}
                                                        {
                                                            term.season
                                                        }
                                                    </option>
                                                )
                                            )}
                                        </select>
                                    </div>

                                    {termId && (
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            onClick={() =>
                                                select(
                                                    'termId',
                                                    ''
                                                )
                                            }
                                            className="h-8 gap-1.5 text-xs text-muted-foreground hover:text-foreground"
                                        >
                                            <RotateCcw className="size-3.5" />
                                            Reset term selection
                                        </Button>
                                    )}
                                </div>
                            )}

                            <Suspense
                                fallback={
                                    <div className="rounded-xl border border-border bg-card p-12">
                                        <PageLoadingFallback />
                                    </div>
                                }
                            >
                                <AcademicHistory
                                    history={student}
                                    loading={
                                        history.status ===
                                        'loading'
                                    }
                                    error={
                                        history.status ===
                                        'error'
                                    }
                                    onRetry={refresh}
                                />
                            </Suspense>
                        </div>
                    )}

                    {activeTab ===
                        'transcript' && (
                        <div className="space-y-6">
                            <Suspense
                                fallback={
                                    <div className="rounded-xl border border-border bg-card p-12">
                                        <PageLoadingFallback />
                                    </div>
                                }
                            >
                                {history.status ===
                                    'success' && (
                                    <Transcript
                                        key={`${studentId}-${year}`}
                                        studentId={
                                            studentId
                                        }
                                        availableYears={
                                            student?.availableYears ??
                                            []
                                        }
                                        selectedYear={
                                            year
                                        }
                                        onSelectYear={(
                                            value
                                        ) =>
                                            select(
                                                'year',
                                                value
                                            )
                                        }
                                        transcript={
                                            transcript.value
                                                ?.data
                                        }
                                        loading={
                                            transcript.status ===
                                            'loading'
                                        }
                                        error={
                                            transcript.status ===
                                            'error'
                                        }
                                        onRetry={
                                            refresh
                                        }
                                    />
                                )}
                            </Suspense>
                        </div>
                    )}
                </>
            )}
        </main>
    );
}