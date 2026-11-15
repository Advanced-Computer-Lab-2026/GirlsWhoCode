
import { useEffect, useRef, lazy, Suspense } from 'react';

import { AdvisingDirectoryControls } from './AdvisingDirectoryControls.jsx';
import { AdvisingDirectoryResults } from './AdvisingDirectoryResults.jsx';
import { AdvisorAttentionQueue } from './AdvisorAttentionQueue.jsx';
import { DirectoryResultsSkeleton } from './DirectorySkeletons.jsx';

import { StudentDetailsSkeleton } from '../student-management/StudentDetails.jsx';
import TableEmptyState from '@/components/shared/TableEmptyState';

const AdvisingStudentSummary = lazy(() =>
    import('./AdvisingStudentSummary.jsx').then((module) => ({
        default: module.AdvisingStudentSummary,
    }))
);

export function AdvisingDirectory({
    state,
    dispatch,
    options,
    optionsStatus,
    onRequestOptions,
    onRetryOptions,
    results,
    attention,
    attentionPage,
    onAttentionPageChange,
    onRetryAttention,
    details,
    onRetryList,
    onRetryDetails,
}) {
    const heading = useRef(null);
    const previousSelection = useRef(state.selectedStudentId);

    useEffect(() => {
        if (
            previousSelection.current !== state.selectedStudentId
        ) {
            heading.current?.focus();
        }

        previousSelection.current = state.selectedStudentId;
    }, [state.selectedStudentId]);

    const matchingDetails =
        details?.studentId === state.selectedStudentId;

    const resultsStatus = results?.status ?? 'idle';

    const isLoading =
        resultsStatus === 'idle' ||
        resultsStatus === 'loading';

    const isEmpty =
        resultsStatus === 'success' &&
        (results?.students?.length ?? 0) === 0;

    const hasSearchOrFilters =
        Boolean(state.criteria.search?.trim()) ||
        Object.entries(state.criteria).some(
            ([key, value]) =>
                ![
                    'search',
                    'page',
                    'pageSize',
                    'scope',
                ].includes(key) &&
                value !== '' &&
                value !== null &&
                value !== undefined
        );

    function handleClearSearchAndFilters() {
        dispatch({ type: 'criteriaCleared' });
    }

    return (
        <section className="guc-advising-directory-layout">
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
                <Suspense fallback={<StudentDetailsSkeleton />}>
                    <AdvisingStudentSummary
                        student={
                            matchingDetails &&
                            details.status === 'success' &&
                            details.student?.id ===
                                state.selectedStudentId
                                ? details.student
                                : null
                        }
                        loading={
                            !matchingDetails ||
                            ['idle', 'loading'].includes(
                                details.status
                            )
                        }
                        error={
                            matchingDetails &&
                            details.status === 'error'
                        }
                        onRetry={onRetryDetails}
                        onBack={() =>
                            dispatch({
                                type: 'returnedToDirectory',
                            })
                        }
                    />
                </Suspense>
            ) : (
                <>
                    <AdvisorAttentionQueue
                        resource={attention}
                        page={attentionPage}
                        onPageChange={onAttentionPageChange}
                        onRetry={onRetryAttention}
                        onSelectStudent={(id) =>
                            dispatch({
                                type: 'studentSelected',
                                id,
                            })
                        }
                    />

                    <div className="guc-advising-directory-listing">
                        <AdvisingDirectoryControls
                            state={state}
                            dispatch={dispatch}
                            options={options}
                            optionsStatus={optionsStatus}
                            onRequestOptions={onRequestOptions}
                            onRetryOptions={onRetryOptions}
                        />

                        {isLoading ? (
                            <DirectoryResultsSkeleton />
                        ) : isEmpty ? (
                            <div className="guc-student-table-wrapper overflow-hidden rounded-xl border border-border bg-card">
                                <TableEmptyState
                                    title={
                                        hasSearchOrFilters
                                            ? 'No matching students'
                                            : 'No students yet'
                                    }
                                    description={
                                        hasSearchOrFilters
                                            ? 'No students match your current search and filters.'
                                            : 'There are no students to display.'
                                    }
                                    actionLabel="Clear search and filters"
                                    onClear={
                                        handleClearSearchAndFilters
                                    }
                                    showAction={
                                        hasSearchOrFilters
                                    }
                                />
                            </div>
                        ) : (
                            <AdvisingDirectoryResults
                                students={
                                    resultsStatus === 'success'
                                        ? results.students
                                        : []
                                }
                                meta={
                                    resultsStatus === 'success'
                                        ? results.meta
                                        : undefined
                                }
                                loading={false}
                                error={
                                    resultsStatus === 'error'
                                }
                                onRetry={onRetryList}
                                onSelectStudent={(id) =>
                                    dispatch({
                                        type: 'studentSelected',
                                        id,
                                    })
                                }
                                scope={state.criteria.scope}
                                onPageChange={(page) =>
                                    dispatch({
                                        type: 'pageChanged',
                                        page,
                                    })
                                }
                            />
                        )}
                    </div>
                </>
            )}
        </section>
    );
}
