
import { useEffect, useRef, lazy, Suspense } from 'react';
import { AdvisingDirectoryControls } from './AdvisingDirectoryControls.jsx';
import { AdvisingDirectoryResults } from './AdvisingDirectoryResults.jsx';
import PageLoadingFallback from '@/components/shared/PageLoadingFallback.jsx';

import {
    Users,
    CircleCheck,
    Clock3,
    CircleMinus,
    Flag,
} from 'lucide-react';

const AdvisingStudentSummary = lazy(() =>
    import('./AdvisingStudentSummary.jsx').then((module) => ({
        default: module.AdvisingStudentSummary,
    }))
);

export function AdvisingDirectory({
    state,
    dispatch,
    options,
    results,
    details,
    onRetryList,
    onRetryDetails,
}) {
    const heading = useRef(null);
    const previousSelection = useRef(state.selectedStudentId);

    useEffect(() => {
        if (previousSelection.current !== state.selectedStudentId) {
            heading.current?.focus();
        }

        previousSelection.current = state.selectedStudentId;
    }, [state.selectedStudentId]);

    const visibleStudents =
        results?.status === 'success' ? results.students : [];

    const normalized = (value) =>
        String(value ?? '').toLowerCase();

    const summary = [
        {
            label: 'Total Students',
            value: results?.meta?.total ?? visibleStudents.length,
            icon: Users,
            tone: 'total',
        },
        {
            label: 'Processed',
            value: visibleStudents.filter(
                (s) => normalized(s.workflowStatus) === 'processed'
            ).length,
            icon: CircleCheck,
            tone: 'processed',
        },
        {
            label: 'Ready for Review',
            value: visibleStudents.filter(
                (s) =>
                    normalized(s.workflowStatus) ===
                    'ready_for_student_review'
            ).length,
            icon: Clock3,
            tone: 'review',
        },
        {
            label: 'Not Started',
            value: visibleStudents.filter(
                (s) =>
                    ['not_started', 'draft'].includes(
                        normalized(s.workflowStatus)
                    )
            ).length,
            icon: CircleMinus,
            tone: 'not-started',
        },
        {
            label: 'Pending Request',
            value: visibleStudents.filter(
                (s) =>
                    Boolean(s.pendingRequestType) &&
                    !['none', 'null'].includes(
                        normalized(s.pendingRequestType)
                    )
            ).length,
            icon: Flag,
            tone: 'pending',
        },
    ];

    const matchingDetails =
        details?.studentId === state.selectedStudentId;

    return (
        <section className="space-y-6">
            <h2
                ref={heading}
                tabIndex={-1}
                className="sr-only"
            >
                {state.selectedStudentId
                    ? 'Advising student details'
                    : 'Advising student directory'}
            </h2>

            {state.selectedStudentId ? (
                <Suspense fallback={<PageLoadingFallback />}>
                    <AdvisingStudentSummary
                        student={
                            matchingDetails &&
                            details.status === 'success' &&
                            details.student?.id === state.selectedStudentId
                                ? details.student
                                : null
                        }
                        loading={
                            matchingDetails &&
                            details.status === 'loading'
                        }
                        error={
                            matchingDetails &&
                            details.status === 'error'
                        }
                        onRetry={onRetryDetails}
                        onBack={() =>
                            dispatch({ type: 'returnedToDirectory' })
                        }
                    />
                </Suspense>
            ) : (
                <>
                    <AdvisingDirectoryControls
                        state={state}
                        dispatch={dispatch}
                        options={options}
                    />

                    {results?.status === 'success' && (
                        <div
                            className="advisor-stats"
                            aria-label="Advising student statistics"
                        >
                            {summary.map(
                                ({ label, value, icon: Icon, tone }) => (
                                    <div
                                        className={`advisor-stat advisor-stat--${tone}`}
                                        key={label}
                                    >
                                        <span className="advisor-stat-icon">
                                            <Icon size={19} />
                                        </span>

                                        <div>
                                            <strong>{value}</strong>
                                            <span>{label}</span>
                                        </div>
                                    </div>
                                )
                            )}

                            <p className="advisor-stat-note">
                                Status and request counts reflect students
                                on the current results page; total students
                                uses the API total.
                            </p>
                        </div>
                    )}

                    {!results || results.status === 'idle' ? (
                        <p
                            role="status"
                            className="text-sm text-muted-foreground"
                        >
                            Search results are not available yet.
                        </p>
                    ) : (
                        <AdvisingDirectoryResults
                            students={
                                results.status === 'success'
                                    ? results.students
                                    : []
                            }
                            meta={
                                results.status === 'success'
                                    ? results.meta
                                    : undefined
                            }
                            loading={results.status === 'loading'}
                            error={results.status === 'error'}
                            onRetry={onRetryList}
                            onSelectStudent={(id) =>
                                dispatch({
                                    type: 'studentSelected',
                                    id,
                                })
                            }
                            onPageChange={(page) =>
                                dispatch({
                                    type: 'pageChanged',
                                    page,
                                })
                            }
                        />
                    )}
                </>
            )}
        </section>
    );
}
