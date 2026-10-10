import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { BookOpenCheck, RefreshCw } from 'lucide-react';

import { Button } from '../components/ui/button.jsx';
import { getMandatoryCourseCandidates } from '../api/studentFeatures.js';
import { useAcademicTerms } from '../features/student-scheduling/useAcademicTerms.js';

function getErrorMessage(error) {
    return error.response?.data?.error?.message || error.message || 'Mandatory courses could not be loaded.';
}

export default function MandatoryCourseCandidatesPage() {
    const { studentId } = useParams();
    const location = useLocation();
    const { status: termsStatus, terms, error: termsError } = useAcademicTerms();

    const [termId, setTermId] = useState('');
    const [retry, setRetry] = useState(0);
    const [result, setResult] = useState({
        requestKey: '',
        status: 'idle',
        data: null,
        error: '',
    });

    const selectedTermId = termId || String(terms[0]?._id ?? '');
    const requestKey = `${studentId}:${selectedTermId}:${retry}`;

    const returnPath = location.pathname.startsWith('/advisor/')
        ? studentId
            ? `/advisor/students/${encodeURIComponent(studentId)}`
            : '/advisor/students'
        : '/coordinator/students';

    useEffect(() => {
        if (!studentId || !selectedTermId) return undefined;

        const controller = new AbortController();

        getMandatoryCourseCandidates(studentId, selectedTermId, {
            signal: controller.signal,
        })
            .then((data) => {
                if (!controller.signal.aborted) {
                    setResult({
                        requestKey,
                        status: 'success',
                        data,
                        error: '',
                    });
                }
            })
            .catch((error) => {
                if (!controller.signal.aborted) {
                    setResult({
                        requestKey,
                        status: 'error',
                        data: null,
                        error: getErrorMessage(error),
                    });
                }
            });

        return () => controller.abort();
    }, [studentId, selectedTermId, retry, requestKey]);

    const visibleResult = result.requestKey === requestKey
        ? result
        : {
            status: selectedTermId ? 'loading' : 'idle',
            data: null,
            error: '',
        };

    return (
        <main className="mx-auto max-w-5xl space-y-6 text-foreground">
            <header className="space-y-3">
                <Link
                    to={returnPath}
                    className="inline-flex text-sm font-medium text-primary hover:underline"
                >
                    ← Back to {location.pathname.startsWith('/advisor/') ? 'student profile' : 'students'}
                </Link>

                <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted">
                        <BookOpenCheck className="h-5 w-5" />
                    </div>

                    <div>
                        <h1 className="text-3xl font-semibold tracking-tight">
                            Mandatory-Course Candidates
                        </h1>
                        <p className="mt-1 text-sm text-muted-foreground">
                            Review failed and unattended courses that remain mandatory for the selected term.
                        </p>
                    </div>
                </div>
            </header>

            <section className="rounded-xl border border-border bg-card p-5">
                <div className="max-w-sm space-y-2">
                    <label htmlFor="candidate-term" className="text-sm font-medium">
                        Academic Term
                    </label>

                    <select
                        id="candidate-term"
                        value={selectedTermId}
                        onChange={(event) => setTermId(event.target.value)}
                        disabled={termsStatus !== 'success'}
                        className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                        {terms.map((term) => (
                            <option key={term._id} value={term._id}>
                                {term.academicYear} · {term.season}
                            </option>
                        ))}
                    </select>
                </div>

                {termsStatus === 'loading' && (
                    <p role="status" className="mt-3 text-sm text-muted-foreground">
                        Loading academic terms…
                    </p>
                )}

                {termsStatus === 'error' && (
                    <p role="alert" className="mt-3 text-sm text-destructive">
                        {termsError}
                    </p>
                )}

                {termsStatus === 'success' && !terms.length && (
                    <p className="mt-3 text-sm text-muted-foreground">
                        No academic terms are available.
                    </p>
                )}
            </section>

            {visibleResult.status === 'loading' && (
                <div
                    role="status"
                    className="rounded-lg border border-border p-5 text-sm text-muted-foreground"
                >
                    Loading mandatory-course candidates…
                </div>
            )}

            {visibleResult.status === 'error' && (
                <section
                    role="alert"
                    className="space-y-3 rounded-lg border border-destructive/40 p-5"
                >
                    <p className="text-sm text-destructive">
                        {visibleResult.error}
                    </p>

                    <Button
                        type="button"
                        variant="outline"
                        className="gap-2"
                        onClick={() => setRetry((value) => value + 1)}
                    >
                        <RefreshCw className="h-4 w-4" />
                        Try Again
                    </Button>
                </section>
            )}

            {visibleResult.status === 'success' &&
                visibleResult.data.courses.length === 0 && (
                    <div className="rounded-xl border border-border bg-card p-6">
                        <h2 className="font-semibold">No Mandatory Courses</h2>
                        <p className="mt-1 text-sm text-muted-foreground">
                            No failed or unattended courses remain mandatory for this term.
                        </p>
                    </div>
                )}

            {visibleResult.status === 'success' &&
                visibleResult.data.courses.length > 0 && (
                    <section className="space-y-4">
                        <div>
                            <h2 className="text-xl font-semibold">
                                Candidate Courses
                            </h2>
                            <p className="text-sm text-muted-foreground">
                                {visibleResult.data.courses.length} course
                                {visibleResult.data.courses.length === 1 ? '' : 's'} found.
                            </p>
                        </div>

                        <div className="grid gap-4">
                            {visibleResult.data.courses.map((course) => (
                                <article
                                    key={course.courseId}
                                    className="rounded-xl border border-border bg-card p-5"
                                >
                                    <div className="flex flex-wrap items-start justify-between gap-3">
                                        <div>
                                            <h3 className="font-semibold">
                                                {course.courseCode}
                                            </h3>
                                            <p className="text-sm text-muted-foreground">
                                                {course.name}
                                            </p>
                                        </div>

                                        <span className="rounded-md bg-muted px-2 py-1 text-xs font-medium">
                                            {course.creditHours} credit hours
                                        </span>
                                    </div>

                                    <div className="mt-4 border-t border-border pt-4">
                                        <p className="text-sm font-medium">
                                            Previous Attempts
                                        </p>

                                        <ul className="mt-2 space-y-2">
                                            {course.attempts.map((attempt, index) => (
                                                <li
                                                    key={`${attempt.academicTermId}-${attempt.attemptType}-${index}`}
                                                    className="rounded-md bg-muted/40 px-3 py-2 text-sm"
                                                >
                                                    <span className="font-medium">
                                                        {attempt.status}
                                                    </span>
                                                    {' · '}
                                                    {attempt.attemptType.replaceAll('_', ' ')}
                                                    {' · '}
                                                    Term {attempt.academicTermId}
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                </article>
                            ))}
                        </div>
                    </section>
                )}
        </main>
    );
}