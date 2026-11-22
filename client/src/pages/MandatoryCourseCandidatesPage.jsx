import PaginatedRows from '@/components/advising/PaginatedRows.jsx';
import { selectActiveAcademicTerm } from '@/features/student-scheduling/selectActiveAcademicTerm.js';
import { SchedulingEmptyState } from '@/features/student-scheduling/SchedulingEmptyState.jsx';

import { useEffect, useState } from 'react';
import { Link, useLocation, useOutletContext, useParams } from 'react-router-dom';
import { BookOpenCheck, RefreshCw } from 'lucide-react';

import { Button } from '../components/ui/button.jsx';
import {
  getMandatoryCourseCandidates,
  selectMandatoryCourse,
  submitMandatoryRemovalRequest,
} from '../api/studentFeatures.js';
import { useAcademicTerms } from '../features/student-scheduling/useAcademicTerms.js';
import { SkeletonLine, SkeletonRows } from '../features/student-scheduling/SchedulingContentSkeleton.jsx';

function getErrorMessage(error) {
  return (
    error.response?.data?.error?.message ||
    error.message ||
    'Something went wrong. Please try again.'
  );
}
const REMOVAL_REASONS = [
  {
    value: 'FIRST_MAKEUP',
    label: 'Incorrect Mandatory Designation — First Makeup',
  },
  {
    value: 'SECOND_MAKEUP',
    label: 'Incorrect Mandatory Designation — Second Makeup',
  },
  {
    value: 'OVER_157_HOURS',
    label: 'Deferral — More Than 157 Completed Hours',
  },
  {
    value: 'RESTRICTED_COURSE_PAIR',
    label: 'Deferral — Restricted CS / Math / Physics Pair',
  },
];

export default function MandatoryCourseCandidatesPage({
  embedded = false,
  inStudentWorkspace = false,
  inDegreeProgress = false,
  studentId: providedStudentId,
  initialTermId = '',
  onChanged,
}) {
  const { studentId: routeStudentId } = useParams();
  const studentId = providedStudentId ?? routeStudentId;
  const location = useLocation();
  const workspace = useOutletContext();
  const standardStudent = inStudentWorkspace && workspace?.student?.studentType === 'NORMAL';
  const {
    status: termsStatus,
    terms,
    error: termsError,
  } = useAcademicTerms();

  const [pendingRemovalCourseIds, setPendingRemovalCourseIds] = useState(() => new Set());
const [termId, setTermId] = useState('');
  const [retry, setRetry] = useState(0);

  const [busyCourseId, setBusyCourseId] = useState(null);
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');

  const [selectedOfferings, setSelectedOfferings] = useState({});

  const [removalCourse, setRemovalCourse] = useState(null);
  const [removalReason, setRemovalReason] = useState('FIRST_MAKEUP');
  const [removalExplanation, setRemovalExplanation] = useState('');

  const [result, setResult] = useState({
    requestKey: '',
    status: 'idle',
    data: null,
    error: '',
  });

const selectedTermId = embedded
  ? initialTermId
  : termId || String(
      terms.find(term => String(term._id) === new URLSearchParams(location.search).get('termId'))?._id
      ?? (inStudentWorkspace ? selectActiveAcademicTerm(terms)?._id : null)
      ?? terms[0]?._id ?? ''
    );
  const requestKey = `${studentId}:${selectedTermId}:${retry}`;

  const isAdvisor = location.pathname.startsWith('/advisor/');

  const returnPath = isAdvisor
    ? studentId
      ? `/advisor/students/${encodeURIComponent(studentId)}`
      : '/advisor/students'
    : studentId
      ? `/coordinator/students?studentId=${encodeURIComponent(studentId)}`
      : '/coordinator/students';

  useEffect(() => {
    if (!studentId || !selectedTermId) return undefined;

    const controller = new AbortController();

    getMandatoryCourseCandidates(studentId, selectedTermId, {
      signal: controller.signal,
    })
      .then((data) => {
        if (controller.signal.aborted) return;

        setResult({
          requestKey,
          status: 'success',
          data,
          error: '',
        });
      })
      .catch((error) => {
        if (controller.signal.aborted) return;

        setResult({
          requestKey,
          status: 'error',
          data: null,
          error: getErrorMessage(error),
        });
      });

    return () => controller.abort();
  }, [studentId, selectedTermId, retry, requestKey]);

  function refreshCourses() {
    setRetry((value) => value + 1);
  }

  function handleTermChange(event) {
    setTermId(event.target.value);
    setActionError('');
    setActionSuccess('');
    setRemovalCourse(null);
    setSelectedOfferings({});
    setPendingRemovalCourseIds(new Set());
  }

  function getOfferingId(course) {
    const offerings = course.offerings ?? [];

    if (offerings.length === 0) return null;

    if (offerings.length === 1) {
      return offerings[0].offeringId;
    }

    return selectedOfferings[course.courseId] || null;
  }

  async function handleSelect(course) {
    if (!canManageMandatoryCourses) return;
    const offeringId = getOfferingId(course);

    setActionError('');
    setActionSuccess('');

    if (!offeringId) {
      setActionError(
        course.offerings?.length
          ? 'Please choose a course offering first.'
          : 'No published offering is available for this course.'
      );
      return;
    }

    if (!selectedTermId) {
      setActionError('Please select an academic term.');
      return;
    }

    setBusyCourseId(course.courseId);

    try {
      await selectMandatoryCourse(
        studentId,
        selectedTermId,
        offeringId
      );

      setActionSuccess(
  `${course.courseCode} was successfully added to the advising draft.`
);

refreshCourses();
onChanged?.();



      refreshCourses();
    } catch (error) {
      setActionError(getErrorMessage(error));
    } finally {
      setBusyCourseId(null);
    }
  }

  function openRemovalForm(course) {
    if (course.removalRequestPending || pendingRemovalCourseIds.has(`${selectedTermId}:${course.courseId}`)) return;
    setRemovalCourse(course);
    setRemovalReason('FIRST_MAKEUP');
    setRemovalExplanation('');
    setActionError('');
    setActionSuccess('');
  }

  function closeRemovalForm() {
   setRemovalCourse(null);
setRemovalExplanation('');


  }

  async function handleRemovalSubmit(event) {
    event.preventDefault();

    if (!removalCourse || !isAdvisor || !canManageMandatoryCourses ||
        removalCourse.removalRequestPending ||
        pendingRemovalCourseIds.has(`${selectedTermId}:${removalCourse.courseId}`)) return;

    if (!selectedTermId) {
      setActionError('Please select an academic term.');
      return;
    }

    const explanation = removalExplanation.trim();

    if (explanation.length < 10) {
      setActionError(
        'Please provide an explanation of at least 10 characters.'
      );
      return;
    }

    setBusyCourseId(removalCourse.courseId);
    setActionError('');
    setActionSuccess('');

    try {
      await submitMandatoryRemovalRequest(studentId, {
        termId: selectedTermId,
        courseId: removalCourse.courseId,
        reasonCode: removalReason,
        reason: explanation,
      });

      setActionSuccess(
        'Removal request submitted successfully. The course remains mandatory until a Coordinator approves the request.'
      );

      setPendingRemovalCourseIds((previous) => {
        const next = new Set(previous);
        next.add(`${selectedTermId}:${removalCourse.courseId}`);
        return next;
      });
      setRemovalCourse(null);
      setRemovalExplanation('');

      refreshCourses();
    } catch (error) {
      const code = error.response?.data?.error?.code;
      if (code === 'REQUEST_ALREADY_PENDING') {
        setPendingRemovalCourseIds((previous) => {
          const next = new Set(previous);
          next.add(`${selectedTermId}:${removalCourse.courseId}`);
          return next;
        });
        setRemovalCourse(null);
        refreshCourses();
      }
      setActionError(getErrorMessage(error));
    } finally {
      setBusyCourseId(null);
    }
  }

  const visibleResult =
    result.requestKey === requestKey
      ? result
      : {
          status: selectedTermId ? 'loading' : 'idle',
          data: null,
          error: '',
        };

  const courses = visibleResult.data?.courses ?? [];
  const draftEditable = visibleResult.data?.draftEditable === true;

  const canManageMandatoryCourses =
  visibleResult.data?.canManageMandatoryCourses === true;
  return (
  <div className={inDegreeProgress ? "workspace-course-section" : "mx-auto max-w-5xl space-y-6 text-foreground"}>
    {/* PAGE HEADER */}

    {inDegreeProgress && <header>
      <h3>Mandatory courses</h3>
      <p className="mt-0.5 text-xs text-muted-foreground">Failed and unattended courses that remain mandatory for the selected term.</p>
    </header>}

    {!embedded && !inDegreeProgress && (
      <header className="space-y-3">
        {!inStudentWorkspace && <Link
          to={returnPath}
          className="inline-flex text-sm font-medium text-primary hover:underline"
        >
          ← Back to {studentId ? 'student details' : 'students'}
        </Link>}

        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted">
            <BookOpenCheck className="h-5 w-5" />
          </div>

          <div>
            <h1 className="text-3xl font-semibold tracking-tight">
              Mandatory Courses
            </h1>

            <p className="mt-1 text-sm text-muted-foreground">
              Review failed and unattended courses that remain
              mandatory for the selected academic term.
            </p>
          </div>
        </div>
           </header>
    )}

      {/* ACADEMIC TERM */}

      {/* ACADEMIC TERM */}

{!embedded && (
  <section className={inDegreeProgress ? "workspace-records-controls" : "rounded-xl border border-border bg-card p-5"}>
        <div className="max-w-sm space-y-2">
          <label
            htmlFor="candidate-term"
            className="text-sm font-medium"
          >
            Academic Term
          </label>

          <select
            id="candidate-term"
            value={selectedTermId}
            onChange={handleTermChange}
            disabled={termsStatus !== 'success'}
            className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {terms.map((term, index) => (
  <option
    key={`${String(term._id)}-${index}`}
    value={term._id}
  >
    {term.academicYear} · {term.season}
  </option>
))}
          </select>
        </div>

        {termsStatus === 'loading' && (
          <p
            role="status"
            className="mt-3 text-sm text-muted-foreground"
          >
            Loading academic terms…
          </p>
        )}

        {termsStatus === 'error' && (
          <p
            role="alert"
            className="mt-3 text-sm text-destructive"
          >
            {termsError}
          </p>
        )}

        {termsStatus === 'success' && !terms.length && (
          <p className="mt-3 text-sm text-muted-foreground">
            No academic terms are available.
          </p>
        )}
        </section>
)}
      {/* ACTION MESSAGES */}

      {actionError && (
        <div
          role="alert"
          className="rounded-lg border border-destructive/40 bg-card p-4 text-sm text-destructive"
        >
          {actionError}
        </div>
      )}

      {actionSuccess && (
        <div
          role="status"
          className="rounded-lg border border-green-300 bg-green-50 p-4 text-sm text-green-800"
        >
          {actionSuccess}
        </div>
      )}

      {/* LOADING */}

      {visibleResult.status === 'loading' && (
        <section className="space-y-4" aria-busy="true">
          <div className="space-y-2">
            <SkeletonLine width={210} height={24} />
            <SkeletonLine width={110} height={14} />
          </div>
          <SkeletonRows count={4} variant="card" />
        </section>
      )}

      {/* ERROR */}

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
            onClick={refreshCourses}
          >
            <RefreshCw className="h-4 w-4" />
            Try Again
          </Button>
        </section>
      )}

      {/* EMPTY STATE */}

      {visibleResult.status === 'success' &&
        courses.length === 0 && (
          <div className="rounded-xl border border-border bg-card p-6">
            <h2 className="font-semibold">
              No Mandatory Courses
            </h2>

            <p className="mt-1 text-sm text-muted-foreground">
              No failed or unattended courses remain mandatory
              for this term.
            </p>
          </div>
        )}

      {/* MANDATORY COURSES LIST */}

      {visibleResult.status === 'success' &&
        courses.length > 0 && (
          <section className="space-y-4">
            <div>
              <h2 className="text-xl font-semibold">
                Candidate Courses
              </h2>

              <p className="text-sm text-muted-foreground">
                {courses.length} course
                {courses.length === 1 ? '' : 's'} found.
              </p>
            </div>

            {courses.every(course => (course.offerings ?? []).length === 0) && (
              <SchedulingEmptyState kind="mandatory" title="No mandatory courses offered this term">
                This student’s mandatory courses have no published offerings for this term.
                You can continue with other eligible courses.
              </SchedulingEmptyState>
            )}

            {!draftEditable && !standardStudent && (
              <div className="rounded-lg border border-border bg-muted/40 p-4 text-sm text-muted-foreground">
                Mandatory courses can only be selected when
                the student has an editable advising draft.
                Create or open an advising draft first.
              </div>
            )}

            <PaginatedRows key={selectedTermId} rows={courses} pageSize={inDegreeProgress ? 10 : undefined} itemLabel="courses" ariaLabel="Mandatory course pagination">
              {pageCourses => <div className="grid gap-4">
              {pageCourses.map((course, courseIndex) => {
                const isRemovalPending =
                  course.removalRequestPending === true ||
                  pendingRemovalCourseIds.has(`${selectedTermId}:${course.courseId}`);
                const offerings = course.offerings ?? [];
                const selectedOfferingId =
                  getOfferingId(course) ?? '';

                return (
                  <article className="rounded-xl border border-border bg-card p-4"
                    key={`${course.courseId}-${courseIndex}`}>
                    {/* COURSE INFORMATION */}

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

                    {/* REQUIREMENT 63: OFFERING SELECTION */}

                    {!course.selected &&
                      draftEditable &&
                      offerings.length > 1 && (
                        <div className="mt-4 space-y-2">
                          <label
                            htmlFor={`offering-${course.courseId}`}
                            className="block text-sm font-medium"
                          >
                            Choose Course Offering
                          </label>

                          <select
                            id={`offering-${course.courseId}`}
                            value={selectedOfferingId}
                            onChange={(event) =>
                              setSelectedOfferings((previous) => ({
                                ...previous,
                                [course.courseId]:
                                  event.target.value,
                              }))
                            }
                            className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
                          >
                            <option value="">
                              Select an offering
                            </option>

                            {offerings.map((offering, index) => (
  <option
    key={`${offering.offeringId}-${index}`}
    value={offering.offeringId}
  >
                                Offering {index + 1}
                                {offering.label
                                  ? ` — ${offering.label}`
                                  : ''}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                    {/* REQUIREMENTS 63 AND 64: ACTION BUTTONS */}

                    {offerings.length > 0 && !standardStudent && (
                    <div className="mt-4 flex flex-wrap gap-3 border-t border-border pt-4">
                      {course.selected ? (
                        <span className="rounded-md bg-green-100 px-3 py-2 text-sm font-medium text-green-800">
                          Selected in Draft
                        </span>
                      ) : (
                        <Button
                          type="button"
                          disabled={
  !canManageMandatoryCourses ||
  !draftEditable ||
  busyCourseId !== null ||
  offerings.length === 0 ||
  (offerings.length > 1 && !selectedOfferingId)
}
                          onClick={() => handleSelect(course)}
                        >
                          {busyCourseId === course.courseId
                            ? 'Saving...'
                            : 'Select Mandatory Course'}
                        </Button>
                      )}

                     {isAdvisor && (
  <Button
    type="button"
    variant="outline"
    disabled={
      !canManageMandatoryCourses ||
      busyCourseId !== null ||
      isRemovalPending
    }
    onClick={() => openRemovalForm(course)}
  >
    {isRemovalPending ? 'Request Pending' : 'Request Removal'}
  </Button>
)}
{isAdvisor && !canManageMandatoryCourses && (
  <p className="mt-2 text-sm text-muted-foreground">
    Only the assigned advisor can add or request removal
    of mandatory courses for this student.
  </p>
)}
                    </div>
                    )}

                    {offerings.length === 0 && (
                      <span className="mt-3 inline-flex rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-800">
                        No published course offering
                      </span>
                    )}
                  </article>
                );
              })}
            </div>}
            </PaginatedRows>
          </section>
        )}

      {/* REQUIREMENT 64: REMOVAL REQUEST FORM */}

      {isAdvisor && removalCourse && (
        <section className="rounded-xl border border-border bg-card p-5">
          <h2 className="text-xl font-semibold">
            Request Mandatory Course Removal
          </h2>

          <p className="mt-2 text-sm text-muted-foreground">
            Course: {removalCourse.courseCode} —{' '}
            {removalCourse.name}
          </p>

          <p className="mt-2 text-sm text-muted-foreground">
            A Coordinator must approve this request before
            the course is removed from the mandatory list.
          </p>

          <form
            className="mt-5 space-y-4"
            onSubmit={handleRemovalSubmit}
          >
            {/* REMOVAL REASON */}

            <div className="space-y-2">
              <label
                htmlFor="removal-reason"
                className="block text-sm font-medium"
              >
                Removal Reason
              </label>

              <select
                id="removal-reason"
                value={removalReason}
                onChange={(event) =>
                  setRemovalReason(event.target.value)
                }
                required
                className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
              >
                {REMOVAL_REASONS.map((reason) => (
                  <option
                    key={reason.value}
                    value={reason.value}
                  >
                    {reason.label}
                  </option>
                ))}
              </select>
            </div>

            {/* EXPLANATION */}

            <div className="space-y-2">
              <label
                htmlFor="removal-explanation"
                className="block text-sm font-medium"
              >
                Explanation
              </label>

              <textarea
                id="removal-explanation"
                required
                minLength={10}
                maxLength={2000}
                rows={4}
                value={removalExplanation}
                onChange={(event) =>
                  setRemovalExplanation(event.target.value)
                }
                className="w-full rounded-md border border-border bg-background p-3 text-sm"
                placeholder="Explain why this mandatory course should be removed..."
              />

              <p className="text-xs text-muted-foreground">
                Provide the academic reason supporting
                this removal request.
              </p>
            </div>

            {/* FORM BUTTONS */}

            <div className="flex flex-wrap gap-3">
              <Button
                type="submit"
                disabled={busyCourseId !== null || !canManageMandatoryCourses ||
                  removalCourse.removalRequestPending === true ||
                  pendingRemovalCourseIds.has(`${selectedTermId}:${removalCourse.courseId}`)}
              >
                {busyCourseId === removalCourse.courseId
                  ? 'Submitting...'
                  : 'Submit Removal Request'}
              </Button>

              <Button
                type="button"
                variant="outline"
                disabled={busyCourseId !== null}
                onClick={closeRemovalForm}
              >
                Cancel
              </Button>
            </div>
          </form>
        </section>
      )}
    </div>
  );
}
