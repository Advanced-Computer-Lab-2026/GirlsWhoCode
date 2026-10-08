import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { getMandatoryCourseCandidates } from '../api/studentFeatures.js';
import { useAcademicTerms } from '../features/student-scheduling/useAcademicTerms.js';

function getErrorMessage(error) {
  return (
    error.response?.data?.error?.message ||
    error.message ||
    'Mandatory courses could not be loaded.'
  );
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
    ? '/advisor/students'
    : '/coordinator/students';

  useEffect(() => {
    if (!studentId || !selectedTermId) return undefined;

    const controller = new AbortController();

    getMandatoryCourseCandidates(studentId, selectedTermId, {
      signal: controller.signal,
    })
      .then((data) => {
        if (!controller.signal.aborted) {
          setResult({ requestKey, status: 'success', data, error: '' });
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

  const visibleResult =
    result.requestKey === requestKey
      ? result
      : { status: selectedTermId ? 'loading' : 'idle', data: null, error: '' };

  return (
    <main className="mx-auto max-w-4xl space-y-6 p-6 text-foreground">
      <header className="space-y-2">
        <Link to={returnPath} className="text-sm text-primary underline">
          Back to students
        </Link>
        <h1 className="text-3xl font-semibold">Mandatory-course candidates</h1>
        <p className="text-sm text-muted-foreground">
          Failed and unattended courses remain mandatory unless an approved
          removal applies.
        </p>
      </header>

      {termsStatus === 'loading' && <p role="status">Loading academic terms…</p>}
      {termsStatus === 'error' && <p role="alert">{termsError}</p>}

      {termsStatus === 'success' && terms.length > 0 && (
        <div className="max-w-sm space-y-2">
          <label htmlFor="candidate-term" className="text-sm font-medium">
            Academic term
          </label>
          <select
            id="candidate-term"
            value={selectedTermId}
            onChange={(event) => setTermId(event.target.value)}
            className="w-full rounded-md border border-border bg-background px-3 py-2"
          >
            {terms.map((term) => (
              <option key={term._id} value={term._id}>
                {term.academicYear} · {term.season}
              </option>
            ))}
          </select>
        </div>
      )}

      {termsStatus === 'success' && terms.length === 0 && (
        <p>No academic terms are available.</p>
      )}

      {visibleResult.status === 'loading' && (
        <p role="status">Loading mandatory courses…</p>
      )}

      {visibleResult.status === 'error' && (
        <section role="alert" className="space-y-3">
          <p>{visibleResult.error}</p>
          <button
            type="button"
            className="rounded-md border border-border px-3 py-2"
            onClick={() => setRetry((value) => value + 1)}
          >
            Try again
          </button>
        </section>
      )}

      {visibleResult.status === 'success' &&
        visibleResult.data.courses.length === 0 && (
          <p className="rounded-lg border border-border p-5 text-muted-foreground">
            No failed or unattended courses remain mandatory for this term.
          </p>
        )}

      {visibleResult.status === 'success' &&
        visibleResult.data.courses.length > 0 && (
          <ul className="space-y-3">
            {visibleResult.data.courses.map((course) => (
              <li
                key={course.courseId}
                className="rounded-lg border border-border bg-card p-4"
              >
                <h2 className="font-semibold">
                  {course.courseCode} · {course.name}
                </h2>
                <p className="text-sm text-muted-foreground">
                  {course.creditHours} credit hours
                </p>
                <ul className="mt-3 space-y-1 text-sm">
                  {course.attempts.map((attempt, index) => (
                    <li
                      key={`${attempt.academicTermId}-${attempt.attemptType}-${index}`}
                    >
                      {attempt.status} · {attempt.attemptType.replaceAll('_', ' ')} ·
                      term {attempt.academicTermId}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
    </main>
  );
}