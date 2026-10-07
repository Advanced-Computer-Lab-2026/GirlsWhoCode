import { useEffect, useRef } from 'react';
import { AdvisingDirectoryControls } from './AdvisingDirectoryControls.jsx';
import { AdvisingDirectoryResults } from './AdvisingDirectoryResults.jsx';
import { AdvisingStudentSummary } from './AdvisingStudentSummary.jsx';

// The page owns resource hooks and passes data down as props.
// No network calls live here.
export function AdvisingDirectory({
    state,
    dispatch,
    options,
    results,
    details,
    academicHistory,
    transcriptProps,
    onRetryList,
    onRetryDetails,
    onRetryHistory,
}) {
    const heading = useRef(null);
    const previousSelection = useRef(state.selectedStudentId);
    useEffect(() => {
        if (previousSelection.current !== state.selectedStudentId) heading.current?.focus();
        previousSelection.current = state.selectedStudentId;
    }, [state.selectedStudentId]);

    const matchingDetails = details?.studentId === state.selectedStudentId;

    return (
        <section className="space-y-6">
            <h1 ref={heading} tabIndex={-1} className="text-2xl font-semibold focus-visible:outline-ring">
                {state.selectedStudentId ? 'Advising student' : 'Advising students'}
            </h1>
            {state.selectedStudentId ? (
                <AdvisingStudentSummary
                    student={
                        matchingDetails &&
                        details.status === 'success' &&
                        details.student?.id === state.selectedStudentId
                            ? details.student
                            : null
                    }
                    loading={matchingDetails && details.status === 'loading'}
                    error={matchingDetails && details.status === 'error'}
                    onRetry={onRetryDetails}
                    onBack={() => dispatch({ type: 'returnedToDirectory' })}
                    academicHistory={academicHistory}
                    onRetryHistory={onRetryHistory}
                    transcriptProps={transcriptProps}
                />
            ) : (
                <>
                    <AdvisingDirectoryControls state={state} dispatch={dispatch} options={options} />
                    {!results || results.status === 'idle' ? (
                        <p role="status">Search results are not available yet.</p>
                    ) : (
                        <AdvisingDirectoryResults
                            students={results.status === 'success' ? results.students : []}
                            meta={results.status === 'success' ? results.meta : undefined}
                            loading={results.status === 'loading'}
                            error={results.status === 'error'}
                            onRetry={onRetryList}
                            onSelectStudent={(id) => dispatch({ type: 'studentSelected', id })}
                            onPageChange={(page) => dispatch({ type: 'pageChanged', page })}
                        />
                    )}
                </>
            )}
        </section>
    );
}
