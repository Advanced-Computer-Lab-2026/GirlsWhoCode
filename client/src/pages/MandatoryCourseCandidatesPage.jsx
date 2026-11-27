import { CourseListPagination, COURSE_PAGE_SIZE } from '@/features/student-scheduling/CourseListPagination.jsx';
import TableWithoutCheckboxes from '@/components/advising/TableWithoutCheckboxes.jsx';
import AcademicTermSelect from '@/components/ui/AcademicTermSelect.jsx';
import PaginatedRows from '@/components/advising/PaginatedRows.jsx';
import { selectActiveAcademicTerm } from '@/features/student-scheduling/selectActiveAcademicTerm.js';
import { toast } from 'sonner';
import { useEffect, useState, useImperativeHandle } from 'react';
import { Link, useLocation, useOutletContext, useParams } from 'react-router-dom';
import { CircleCheck, Plus, Layers, Clock } from 'lucide-react';
import { ActionDialog } from '@/components/shared/ActionDialog.jsx';
import { Button } from '../components/ui/button.jsx';
import {
  getMandatoryCourseCandidates,
  selectMandatoryCourse,
  submitMandatoryRemovalRequest,
} from '../api/studentFeatures.js';
import { useAcademicTerms } from '../features/student-scheduling/useAcademicTerms.js';
import { SkeletonLine } from '../features/student-scheduling/SchedulingContentSkeleton.jsx';
import { AcademicRecordsLoading, MandatoryCoursesCardBody, MandatoryCoursesPendingBody, MandatoryCoursesTableLoading } from '../features/advising-directory/AcademicRecordsSection.jsx';
import {
    BookOpenCheck,
    RefreshCw,
    BookOpen,


    Info,
    CircleAlert,
} from 'lucide-react';

import { CircleMinus } from 'lucide-react';

function MandatoryRemovalIcon() {
    return (
        <span
            className="mandatory-removal-icon"
            aria-hidden="true"
        >
            <BookOpen className="mandatory-removal-book" />

            <CircleMinus className="mandatory-removal-minus" />
        </span>
    );
}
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
    unified = false,
    unifiedControls,
    onUnifiedSummary,
    inStudentWorkspace = false,
    inDegreeProgress = false,
    studentId: providedStudentId,
    initialTermId = '',
    onChanged,
    onMandatoryCompleted,
}) {
  const { studentId: routeStudentId } = useParams();
  const studentId = providedStudentId ?? routeStudentId;
  const location = useLocation();
  const workspace = useOutletContext();
  const consolidated = inDegreeProgress && workspace?.coordinatorAdvising;
  const compactRecords = !embedded && inDegreeProgress && (
    location.pathname.startsWith('/coordinator/') ||
    location.pathname.startsWith('/advisor/')
  );
  const standardStudent = inStudentWorkspace && workspace?.student?.studentType === 'NORMAL';
  const {
    status: termsStatus,
    terms,
    error: termsError,
  } = useAcademicTerms();

  const [pendingRemovalCourseIds, setPendingRemovalCourseIds] = useState(() => new Set());
const [termId, setTermId] = useState('');
  const [retry, setRetry] = useState(0);
  const [loadingShapes, setLoadingShapes] = useState({});

  const [busyCourseId, setBusyCourseId] = useState(null);
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');

  const [selectedOfferings, setSelectedOfferings] = useState({});
  const [checkedCourses, setCheckedCourses] = useState({});
  const [bulkBusy, setBulkBusy] = useState(false);

  const [removalCourse, setRemovalCourse] = useState(null);
  const [removalReason, setRemovalReason] = useState('FIRST_MAKEUP');
  const [removalExplanation, setRemovalExplanation] = useState('');
const [removalValidationAttempted, setRemovalValidationAttempted] =
    useState(false);
const removalExplanationError =
    !removalValidationAttempted
        ? ''
        : !removalExplanation.trim()
            ? 'Please provide an explanation.'
            : removalExplanation.trim().length < 10
                ? 'Explanation must contain at least 10 characters.'
                : '';

const removalReasonError =
    removalValidationAttempted && !removalReason
        ? 'Please select a removal reason.'
        : '';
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

        setLoadingShapes(previous => ({ ...previous, [JSON.stringify([studentId, selectedTermId])]: {
          count: data.courses?.length ?? 0,
          draftEditable: data.draftEditable === true,
        } }));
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

  function selectTerm(value) {
    setTermId(value);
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

  async function handleSelect(
    course,
    { silent = false } = {}
) {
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

     if (!silent) {
    toast.success(`${course.courseCode} added to draft.`);
}

if (!(unified && silent)) { refreshCourses(); onChanged?.(); }



      if (!(unified && silent)) refreshCourses();
      return true;
    } catch (error) {
      setActionError(getErrorMessage(error));
      return false;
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
    setRemovalValidationAttempted(false);
  }

  function closeRemovalForm() {
   setRemovalCourse(null);
setRemovalExplanation('');
setRemovalValidationAttempted(false);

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

      if (isAdvisor) {
        toast.success('Removal request submitted successfully.', { description: 'The course remains mandatory until a Coordinator approves the request.' });
      } else {
        setActionSuccess('Removal request submitted successfully. The course remains mandatory until a Coordinator approves the request.');
      }

      setPendingRemovalCourseIds((previous) => {
        const next = new Set(previous);
        next.add(`${selectedTermId}:${removalCourse.courseId}`);
        return next;
      });
      setRemovalCourse(null);
      setRemovalExplanation('');

      refreshCourses();
      if (unified) onChanged?.();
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

  const loadingShape = loadingShapes[JSON.stringify([studentId, selectedTermId])];
  const compactLoading = compactRecords && (termsStatus === 'loading' || visibleResult.status === 'loading');
  const courses = visibleResult.data?.courses ?? [];
  const offeredCourses = courses.filter(course => (course.offerings ?? []).length > 0);
  const [coursePage, setCoursePage] = useState(0);
  const page = Math.min(coursePage, Math.max(0, Math.ceil(offeredCourses.length / COURSE_PAGE_SIZE) - 1));
  useEffect(() => { setCoursePage(page); }, [page]);
  const pageCourses = unified ? offeredCourses.slice(page * COURSE_PAGE_SIZE, (page + 1) * COURSE_PAGE_SIZE) : offeredCourses;
  const displayedCourses = embedded ? offeredCourses : courses;
  const totalCredits = courses.reduce((sum, course) => sum + (Number(course.creditHours) || 0), 0);
  const draftEditable = visibleResult.data?.draftEditable === true;

  const canManageMandatoryCourses =
  visibleResult.data?.canManageMandatoryCourses === true;
  const selectionScope = `${studentId}:${selectedTermId}`;
  const checked = checkedCourses[selectionScope] ?? (unified ? offeredCourses.filter(c => !c.selected && canManageMandatoryCourses && draftEditable && !standardStudent && getOfferingId(c)).map(c => c.courseId) : []);
  const selectable = offeredCourses.filter(course => !course.selected &&
    canManageMandatoryCourses && draftEditable && !standardStudent && getOfferingId(course));
  const queued = unified ? selectable : selectable.filter(course => checked.includes(course.courseId));
const willCompleteMandatoryStep =
    embedded &&
    typeof onMandatoryCompleted === 'function' &&
    queued.length > 0 &&
    offeredCourses
        .filter((course) => !course.selected)
        .every((course) =>
            queued.some(
                (item) => item.courseId === course.courseId
            )
        );
  const locked = bulkBusy || busyCourseId !== null;
  function setChecked(ids) {
    setCheckedCourses(previous => ({ ...previous, [selectionScope]: ids }));
  }
  async function addCheckedCourses() {
    if (locked || !queued.length) return !locked;

const startedAt = Date.now();

setBulkBusy(true);



    const remaining = unified ? queued.map(c => c.courseId) : [...checked];
    const addedCourseIds = new Set();

    const missingCourses = offeredCourses.filter(
        (course) => !course.selected
    );

    let failed = false;

    try {
        for (const course of queued) {
            const success = await handleSelect(
                course,
                { silent: true }
            );

            if (!success) {
                failed = true;
                break;
            }

            addedCourseIds.add(course.courseId);

            remaining.splice(
                remaining.indexOf(course.courseId),
                1
            );

            setChecked([...remaining]);
        }

        const allMandatoryAdded =
            !failed &&
            missingCourses.length > 0 &&
            missingCourses.every((course) =>
                addedCourseIds.has(course.courseId)
            );

        if (
    allMandatoryAdded &&
    embedded &&
    typeof onMandatoryCompleted === 'function'
) {
    const elapsed = Date.now() - startedAt;

    const remainingDelay = Math.max(
        0,
        1000 - elapsed
    );

    if (remainingDelay > 0) {
        await new Promise((resolve) =>
            setTimeout(resolve, remainingDelay)
        );
    }

    onMandatoryCompleted();
} else if (addedCourseIds.size > 0) {
            const count = addedCourseIds.size;

            toast.success(
                `${count} mandatory ${
                    count === 1 ? 'course' : 'courses'
                } added to draft.`
            );
        }
        return !failed;
    } finally {
        if (unified) refreshCourses();
        setBulkBusy(false);
    }
}
  const unifiedHours = queued.reduce((sum, c) => sum + Number(c.creditHours || 0), 0);
  const unifiedReady = visibleResult.status === 'success' && draftEditable && offeredCourses.every(c => c.selected || selectable.includes(c));
  useImperativeHandle(unifiedControls, () => ({ save: addCheckedCourses }));
  useEffect(() => {
    if (unified) onUnifiedSummary?.({ count: queued.length, hours: unifiedHours, ready: unifiedReady, busy: locked });
  }, [unified, onUnifiedSummary, queued.length, unifiedHours, unifiedReady, locked]);
  const CandidateHeading = consolidated ? "header" : "div";
  const mandatoryHeading = <header>
      <h3>Mandatory courses</h3>
      <p className="mt-0.5 text-xs text-muted-foreground">Failed and unattended courses that remain mandatory for the selected term.</p>
    </header>;
  return (
  <div className={unified ? "unified-mandatory" : consolidated ? "workspace-course-section coordinator-advising-mandatory" : inDegreeProgress ? "workspace-course-section" : "mx-auto max-w-5xl space-y-6 text-foreground"}>
    {/* PAGE HEADER */}

    {inDegreeProgress && !consolidated && !compactRecords && mandatoryHeading}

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
  <section className={compactRecords ? "acl-mandatory-controls rounded-xl border border-border bg-card" : consolidated ? "workspace-records-controls coordinator-advising-mandatory-controls" : inDegreeProgress ? "workspace-records-controls" : "rounded-xl border border-border bg-card p-5"}>
        {compactRecords ? <header className="acl-mandatory-summary-line">
          <div><h3><BookOpenCheck aria-hidden="true" size={22} /> Mandatory courses</h3><p>Failed and unattended courses that remain mandatory for the selected term.</p></div>
        </header> : consolidated && mandatoryHeading}
        <div className={compactRecords ? "acl-mandatory-term" : "max-w-sm space-y-2"}>
          {(compactRecords || location.pathname.startsWith('/coordinator/')) ? (
            <AcademicTermSelect
              id="candidate-term"
              terms={terms}
              value={selectedTermId}
              onChange={selectTerm}
              disabled={termsStatus !== 'success' || !terms.length}
            />
          ) : <>
            <label
              htmlFor="candidate-term"
              className="text-sm font-medium"
            >
              Academic Term
            </label>

            <select
              id="candidate-term"
              value={selectedTermId}
              onChange={event => selectTerm(event.target.value)}
              disabled={termsStatus !== 'success'}
              className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {terms.map((term, index) => (
                <option key={`${String(term._id)}-${index}`} value={term._id}>
                  {term.academicYear} · {term.season}
                </option>
              ))}
            </select>
          </>}
        </div>

        {compactRecords && <div className="acl-mandatory-metrics" aria-live="polite">
          <div><Layers aria-hidden="true" size={20} /><span>Courses</span><strong>{visibleResult.status === 'success' ? courses.length : visibleResult.status === 'loading' || termsStatus === 'loading' ? <SkeletonLine width="2rem" height={20} /> : '—'}</strong></div>
          <div><Clock aria-hidden="true" size={20} /><span>Credit hours</span><strong>{visibleResult.status === 'success' ? `${totalCredits} Cr` : visibleResult.status === 'loading' || termsStatus === 'loading' ? <SkeletonLine width="3rem" height={20} /> : '—'}</strong></div>
        </div>}

        {!compactRecords && termsStatus === 'loading' && (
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
        {compactLoading && !loadingShape && <MandatoryCoursesPendingBody />}
        {compactLoading && loadingShape?.count === 0 && <MandatoryCoursesCardBody loading />}
        {compactRecords && termsStatus === 'success' && visibleResult.status === 'success' && courses.length === 0 && <MandatoryCoursesCardBody />}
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
      {compactLoading && loadingShape?.count > 0 && <MandatoryCoursesTableLoading
        count={loadingShape.count}
        showDraftNotice={!standardStudent && loadingShape?.draftEditable !== true}
      />}

      {!compactRecords && visibleResult.status === 'loading' && (
        <AcademicRecordsLoading studentSection="mandatory-courses" includeControls={false} refined={consolidated} mandatoryTable={compactRecords} />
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

      {!compactRecords && visibleResult.status === 'success' &&
        courses.length === 0 && (
          <MandatoryEmptyState title="No Mandatory Courses">
            No failed or unattended courses remain mandatory for this term.
          </MandatoryEmptyState>
        )}

      {embedded && visibleResult.status === 'success' && offeredCourses.length > 0 && (
        <section className="mc-guided">
          {!unified && <header className="mc-guided-heading">
            <BookOpen aria-hidden="true" />
            <div><h2>Mandatory Courses</h2><p>Select required courses before adding other courses to the schedule.</p></div>
          </header>}
          
          {isAdvisor && !canManageMandatoryCourses && <p className="mc-guided-muted">Only the assigned advisor can add or request removal of mandatory courses for this student.</p>}
          {!unified && <div className="mc-guided-toolbar">
            <span>{queued.length} selected to add · {offeredCourses.filter(c => c.selected).length} in draft</span>
            <div><button type="button" disabled={locked || !selectable.length} onClick={() => setChecked(selectable.map(c => c.courseId))}>Select all</button><button type="button" disabled={locked || !checked.length} onClick={() => setChecked([])}>Deselect all</button></div>
          </div>}
          <div className="mc-guided-list">
            {pageCourses.map(course => {
              const offerings = course.offerings ?? [];
              const pending = course.removalRequestPending === true || pendingRemovalCourseIds.has(`${selectedTermId}:${course.courseId}`);
              const eligible = selectable.includes(course);
              return <article className="mc-guided-row" key={course.courseId}>
                <input type="checkbox" className="mai-course-checkbox" aria-label={`Select ${course.name}`} checked={unified || course.selected || (eligible && checked.includes(course.courseId))} disabled={unified || locked || !eligible} onChange={event => setChecked(event.target.checked ? [...checked, course.courseId] : checked.filter(id => id !== course.courseId))} />
                <div className="mc-guided-course">
    <div className="mandatory-course-title-line">
        <h3>{course.name}</h3>{unified && <span className="unified-badge">Mandatory</span>}

        {course.selected && (
            <span className="mandatory-draft-status">
                <CircleCheck aria-hidden="true" />
                In draft
            </span>
        )}
    </div>

    <p>
        {course.courseCode} · {course.creditHours} credit hours
    </p>
                  {!course.selected && draftEditable && offerings.length > 1 && <select aria-label={`Offering for ${course.name}`} disabled={locked} value={getOfferingId(course) ?? ''} onChange={event => setSelectedOfferings(previous => ({...previous, [course.courseId]: event.target.value}))}><option value="">Select an offering</option>{offerings.map((offering, index) => <option key={`${offering.offeringId}-${index}`} value={offering.offeringId}>Offering {index + 1}{offering.label ? ` — ${offering.label}` : ''}</option>)}</select>}
                </div>
                <div className="mc-guided-actions">{isAdvisor && !standardStudent && <button type="button" disabled={locked || !canManageMandatoryCourses || pending} onClick={() => openRemovalForm(course)}>{pending ? 'Request Pending' : 'Request removal'}</button>}</div>
              </article>;
            })}
          </div>
          {unified && <CourseListPagination count={offeredCourses.length} page={page} onPageChange={setCoursePage} />}
          {!unified && <footer className="mc-guided-footer">
    <span>
        {queued.reduce(
            (sum, course) =>
                sum + Number(course.creditHours || 0),
            0
        )}{' '}
        credit hours selected to add
    </span>

    <div className="mc-guided-footer-action">
        <Button
            type="button"
            className="mc-guided-add"
            disabled={locked || !queued.length}
            onClick={addCheckedCourses}
        >
            {bulkBusy
                ? 'Adding courses…'
                : 'Add mandatory courses'}
        </Button>

        {willCompleteMandatoryStep && !bulkBusy && (
            <span className="mc-guided-next-hint">
                Next step: Bachelor Project
            </span>
        )}
    </div>
</footer>}
        </section>
      )}

      {/* MANDATORY COURSES LIST */}

      {(!embedded || offeredCourses.length === 0) && visibleResult.status === 'success' &&
        courses.length > 0 && (
          <section className={compactRecords ? "acl-mandatory-results" : consolidated ? "coordinator-advising-candidates" : "space-y-4"}>
            {!compactRecords && !(embedded && unified && offeredCourses.length === 0) && <CandidateHeading className={embedded ? "mc-list-heading" : undefined}>
              {embedded ? (
                <header className="mc-step-heading">
                  <BookOpen aria-hidden="true" />
                  <div>
                    <h2>Mandatory Courses</h2>
                    <p>Select required courses before adding other courses to the schedule.</p>
                  </div>
                </header>
              ) : <h2 className="text-xl font-semibold">Candidate Courses</h2>}

              <p className="text-sm text-muted-foreground">
                {embedded
                  ? `${offeredCourses.filter(course => course.selected).length} of ${offeredCourses.length} available courses selected`
                  : `${courses.length} course${courses.length === 1 ? '' : 's'} found.`}
              </p>
            </CandidateHeading>}

            {courses.every(course => (course.offerings ?? []).length === 0) && (
              <MandatoryEmptyState title="No mandatory courses offered this term">
                This student’s mandatory courses have no published offerings for this term.
                You can continue with other eligible courses.
              </MandatoryEmptyState>
            )}

            {!draftEditable && !standardStudent && (
              <div className="coordinator-mandatory-draft-notice rounded-lg border border-border bg-muted/40 p-4 text-sm text-muted-foreground">
                {consolidated && <Info size={17} aria-hidden="true" />}
                Mandatory courses can only be selected when
                the student has an editable advising draft.
                Create or open an advising draft first.
              </div>
            )}

            {(() => {
              const renderCourseStatus = course => {
                const available = (course.offerings ?? []).length > 0;
                const label = course.selected ? 'Selected in Draft' : available ? 'Available' : 'No published course offering';
                const tone = course.selected ? 'success' : available ? 'neutral' : 'warning';
                return <span className={`acl-mandatory-status acl-status-tone--${tone}`}>{label}</span>;
              };
              const renderCourseActions = course => {
                const isRemovalPending =
                  course.removalRequestPending === true ||
                  pendingRemovalCourseIds.has(`${selectedTermId}:${course.courseId}`);
                const offerings = course.offerings ?? [];
                const selectedOfferingId =
                  getOfferingId(course) ?? '';

                if (compactRecords && (standardStudent || !offerings.length ||
                    (course.selected || !draftEditable || !canManageMandatoryCourses) && !isAdvisor)) {
                  return <span aria-label="No action available">—</span>;
                }
                return (
                    <div className={compactRecords ? "acl-mandatory-row-actions" : embedded ? "mc-course-actions" : "contents"}>
                    {/* REQUIREMENT 63: OFFERING SELECTION */}

                    {!course.selected &&
                      draftEditable &&
                      offerings.length > 1 && (
                        <div className={compactRecords ? "acl-mandatory-offering" : "mt-4 space-y-2"}>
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
                    <div className={compactRecords ? "acl-mandatory-action-buttons" : embedded ? "mc-action-stack" : consolidated ? "coordinator-advising-mandatory-actions" : "mt-4 flex flex-wrap gap-3 border-t border-border pt-4"}>
                      {course.selected ? (compactRecords ? null : (
                        <span className={compactRecords ? "acl-mandatory-status acl-status-tone--success" : embedded ? "mc-selected" : "rounded-md bg-green-100 px-3 py-2 text-sm font-medium text-green-800"}>
                          {embedded && <CircleCheck aria-hidden="true" />}
                          {embedded ? "Selected in draft" : "Selected in Draft"}
                        </span>
                      )) : (
                        <Button
                          type="button"
                          disabled={
  !canManageMandatoryCourses ||
  !draftEditable ||
  busyCourseId !== null ||
  offerings.length === 0 ||
  (offerings.length > 1 && !selectedOfferingId)
}
                          className={compactRecords ? "acl-mandatory-select-button" : embedded ? "mc-select-button" : undefined}
                          onClick={() => handleSelect(course)}
                        >
                          {busyCourseId === course.courseId
                            ? 'Saving...'
                            : embedded ? <><Plus aria-hidden="true" /> Select course</> : 'Select Mandatory Course'}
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
    className={embedded ? "mc-removal-button" : undefined}
    onClick={() => openRemovalForm(course)}
  >
    {isRemovalPending ? 'Request Pending' : embedded ? 'Request removal' : 'Request Removal'}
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

                    {!compactRecords && offerings.length === 0 && (
                      <span className={compactRecords ? "acl-mandatory-status acl-status-tone--warning" : "mt-3 inline-flex rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-800"}>
                        No published course offering
                      </span>
                    )}
                    </div>
                );
              };
              const renderCourses = pageCourses => {
                if (compactRecords) return <TableWithoutCheckboxes
                  className="acl-mandatory-table"
                  columns={[
                    { key: 'mandatoryCode', label: 'Course Code', render: course => course.courseCode },
                    { key: 'mandatoryName', label: 'Course Name', render: course => course.name },
                    { key: 'mandatoryCredits', label: 'Credit Hours', render: course => course.creditHours },
                    { key: 'mandatoryStatus', label: 'Status', render: renderCourseStatus },
                    { key: 'mandatoryAction', label: 'Action', render: renderCourseActions },
                  ]}
                  rows={pageCourses} getRowId={course => course.courseId}
                />;
                const content = <div className={embedded ? "mc-table" : consolidated ? "coordinator-advising-mandatory-grid" : "grid gap-4"}>
                  {embedded && <div className="mc-table-header" aria-hidden="true"><span>Course</span><span>Credits</span><span>Status / Action</span></div>}
                  {pageCourses.map((course, courseIndex) => {
                return (
                  <article className={embedded ? `mc-course-row${course.selected ? " mc-course-row--selected" : ""}` : "rounded-xl border border-border bg-card p-4"}
                    key={`${course.courseId}-${courseIndex}`}>
                    {/* COURSE INFORMATION */}

                    <div className={embedded ? "mc-course-info" : "flex flex-wrap items-start justify-between gap-3"}>
                      <div>
                        <h3 className="font-semibold">
                          {embedded ? course.name : course.courseCode}
                        </h3>

                        <p className="text-sm text-muted-foreground">
                          {embedded ? course.courseCode : course.name}
                        </p>
                      </div>

                      <span className={embedded ? "mc-course-credits" : "rounded-md bg-muted px-2 py-1 text-xs font-medium"}>
                        {course.creditHours}{embedded ? " h" : " credit hours"}
                      </span>
                    </div>

                    {renderCourseActions(course)}
                  </article>
                );
              })}
            </div>;
                return embedded && pageCourses.length === 0 ? null : content;
              };
              return embedded ? renderCourses(displayedCourses) : (
                <PaginatedRows integrated={compactRecords || (inDegreeProgress && workspace?.coordinatorNormal)} key={selectedTermId} rows={displayedCourses} pageSize={inDegreeProgress ? 10 : undefined} itemLabel={consolidated && displayedCourses.length === 1 ? "course" : "courses"} ariaLabel="Mandatory course pagination">
                  {renderCourses}
                </PaginatedRows>
              );
            })()}
          </section>
        )}

      {/* REQUIREMENT 64: REMOVAL REQUEST FORM */}

{isAdvisor && removalCourse && (
    <ActionDialog
        open={Boolean(removalCourse)}
        onClose={closeRemovalForm}
        title="Request Mandatory Course Removal"
        description="Submit a request to remove a course from the mandatory list."
        icon={MandatoryRemovalIcon}
        busy={busyCourseId !== null}
    >
        <div className="action-dialog-context">
            <h3>{removalCourse.name}</h3>

            <p>
                {removalCourse.courseCode}
                {' · '}
                {removalCourse.creditHours} credit hours
            </p>
        </div>

        <div className="action-dialog-notice">
            <Info aria-hidden="true" />

            <span>
                A Coordinator must approve this request before
                the course is removed from the mandatory list.
            </span>
        </div>

        <form
            noValidate
            onSubmit={(event) => {
                event.preventDefault();

                setRemovalValidationAttempted(true);

                if (
                    !removalReason ||
                    removalExplanation.trim().length < 10
                ) {
                    return;
                }

                handleRemovalSubmit(event);
            }}
        >
            {/* Removal reason */}

            <div className="action-dialog-field">
                <label htmlFor="removal-reason">
                    Removal Reason

                    <span
                        className="action-dialog-required"
                        aria-hidden="true"
                    >
                        *
                    </span>
                </label>

                <select
                    id="removal-reason"
                    value={removalReason}
                    onChange={(event) =>
                        setRemovalReason(event.target.value)
                    }
                    required
                    aria-invalid={Boolean(removalReasonError)}
                    aria-describedby={
                        removalReasonError
                            ? 'removal-reason-error'
                            : undefined
                    }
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

                {removalReasonError && (
                    <p
                        id="removal-reason-error"
                        role="alert"
                        className="action-dialog-field-error"
                    >
                        <CircleAlert aria-hidden="true" />

                        {removalReasonError}
                    </p>
                )}
            </div>

            {/* Explanation */}

            <div className="action-dialog-field">
                <label htmlFor="removal-explanation">
                    Explanation

                    <span
                        className="action-dialog-required"
                        aria-hidden="true"
                    >
                        *
                    </span>
                </label>

                <textarea
                    id="removal-explanation"
                    required
                    minLength={10}
                    maxLength={2000}
                    rows={3}
                    value={removalExplanation}
                    onChange={(event) =>
                        setRemovalExplanation(event.target.value)
                    }
                    aria-invalid={Boolean(
                        removalExplanationError
                    )}
                    aria-describedby={
                        removalExplanationError
                            ? 'removal-explanation-error'
                            : undefined
                    }
                    placeholder="Explain why this mandatory course should be removed..."
                />

                {removalExplanationError && (
                    <p
                        id="removal-explanation-error"
                        role="alert"
                        className="action-dialog-field-error"
                    >
                        <CircleAlert aria-hidden="true" />

                        {removalExplanationError}
                    </p>
                )}
            </div>

            {/* Existing API errors */}

            {actionError && (
                <p
                    role="alert"
                    className="action-dialog-field-error"
                >
                    <CircleAlert aria-hidden="true" />

                    {actionError}
                </p>
            )}

            {/* Form buttons */}

            <div className="action-dialog-footer">
                <Button
                    type="button"
                    variant="outline"
                    className="action-dialog-cancel"
                    disabled={busyCourseId !== null}
                    onClick={closeRemovalForm}
                >
                    Cancel
                </Button>

                <Button
                    type="submit"
                    className="action-dialog-submit"
                    disabled={
                        busyCourseId !== null ||
                        !canManageMandatoryCourses ||
                        removalCourse.removalRequestPending === true ||
                        pendingRemovalCourseIds.has(
                            `${selectedTermId}:${removalCourse.courseId}`
                        )
                    }
                >
                    {busyCourseId === removalCourse.courseId
                        ? 'Submitting...'
                        : 'Submit Removal Request'}
                </Button>
            </div>
        </form>
    </ActionDialog>
)}
    </div>
  );
}

function MandatoryEmptyState({ title, children }) {
  return (
    <div className="mc-empty-state">
      <div className="mc-empty-content">
        <div className="mc-empty-icon" aria-hidden="true">
          <BookOpen />
          <span className="mc-empty-rays"><i /><i /><i /></span>
        </div>
        <h2>{title}</h2>
        <p>{children}</p>
      </div>
    </div>
  );
}
