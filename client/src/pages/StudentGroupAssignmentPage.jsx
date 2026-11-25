import AcademicTermSelect from '../components/ui/AcademicTermSelect.jsx';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { showStepTransitionToast } from '../components/shared/StepTransitionToast.jsx';
import {
  UsersRound,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  Check,
  RefreshCw,
} from 'lucide-react';
import AdvisorPageHeader from '../components/advising/AdvisorPageHeader.jsx';
import DirectoryTabs from '../components/advising/DirectoryTabs.jsx';
import DirectorySearch from '../components/advising/DirectorySearch.jsx';
import StudentTable from '../components/advising/StudentTable.jsx';
import AdvisorDirectoryPagination from '../components/advising/AdvisorDirectoryPagination.jsx';
import FilterResetEmptyState from '../components/shared/FilterResetEmptyState.jsx';
import { DirectoryResultsSkeleton } from '../features/advising-directory/DirectorySkeletons.jsx';
import { Button } from '../components/ui/button.jsx';
import {
  AlertDialog,
  AlertDialogTrigger,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from '../components/ui/alert-dialog.jsx';
import { useDirectoryResource } from '../features/advising-directory/useDirectoryResource.js';
import { useAcademicTerms } from '../features/student-scheduling/useAcademicTerms.js';
import { selectActiveAcademicTerm } from '../features/student-scheduling/selectActiveAcademicTerm.js';
import { useAuth } from '../context/useAuth.js';
import {
  MAX_SELECTION,
  assignmentError,
  compatibilityIssues,
  contextKey,
  freezeOperation,
  readAssignmentCriteria,
  recoverReceipt,
  runAssignmentBatch,
  templateFingerprint,
} from '../features/student-group-assignment/assignmentWorkflow.js';
import {
  loadAssignmentOptions,
  loadAssignmentStudents,
  loadAssignmentTemplates,
  preflightAssignment,
  sendAssignment,
} from '../features/student-group-assignment/assignmentApi.js';

import { getCourseOfferings } from '../api/courseOfferings.js';
import { weekdayLabel } from '../lib/weekdays.js';
import './student-group-assignment.css';

const modes = [
  { id: 'assign', label: 'Assign Schedule' },
  { id: 'reassign', label: 'Reassign Schedule' },
];

const GROUP_STEPS = [
  {
    id: 'cohort',
    label: 'Term & Cohort',
    title: 'Select Operation & Academic Cohort',
    description: 'Choose whether to assign or reassign, and pick the academic term, major, and semester.',
  },
  {
    id: 'group',
    label: 'Study Group',
    title: 'Choose Target Published Group Template',
    description: 'Select the study group and inspect its enrolled capacity, course slots, and timetable.',
  },
  {
    id: 'students',
    label: 'Select Students',
    title: 'Find and Select Normal Students',
    description: 'Search by student ID or name, and check off eligible students to place into this group.',
  },
  {
    id: 'review',
    label: 'Review & Assign',
    title: 'Verify Compatibility and Confirm Assignment',
    description: 'Review the selected cohort, run preflight validation, and execute standard schedule assignments.',
  },
];

const FORWARD_TRANSITIONS = {
  1: {
    loading: 'Preparing study groups',
    description: 'Loading published study groups for the selected academic cohort…',
    ready: 'Study groups are ready',
    error: 'Groups could not be loaded',
  },
  2: {
    loading: 'Preparing student selection',
    description: 'Loading matching Normal Students for the selected cohort…',
    ready: 'Student selection is ready',
    error: 'Students could not be loaded',
  },
  3: { ready: 'Selection is ready for review' },
};

const resultLabels = {
  success: 'Successful assignment',
  failed: 'Confirmed failure',
  uncertain: 'Outcome needs verification',
  not_attempted: 'Not attempted',
  pending: 'Waiting',
  sending: 'Processing',
};

const emptyStudents = [];

function readReceipt(key) {
  try {
    return recoverReceipt(JSON.parse(sessionStorage.getItem(key)));
  } catch {
    return null;
  }
}

function useDebouncedSearch(value) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), 250);
    return () => clearTimeout(timer);
  }, [value]);
  return settled;
}

function Feedback({ title, children, onRetry }) {
  return (
    <div className="ga-feedback" role="alert">
      <strong>{title}</strong>
      <p>{children}</p>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

async function loadTermOfferings(termId, signal) {
  const offerings = new Map();
  let page = 1;
  let totalPages;
  do {
    const response = await getCourseOfferings(termId, page, 100, { signal });
    for (const offering of response.data) offerings.set(String(offering._id), offering);
    totalPages = response.meta?.totalPages ?? 1;
    page += 1;
  } while (page <= totalPages && !signal.aborted);
  return offerings;
}

function CurriculumPreview({ template, offerings, onRetry }) {
  const assignments = template.courseAssignments ?? [];
  return (
    <section className="ga-curriculum" aria-label="Curriculum and slots preview">
      <header>
        <h3>Curriculum &amp; Slots Preview · Group {template.studyGroupNumber}</h3>
        <span className="ga-published">Published</span>
      </header>
      {assignments.length === 0 ? (
        <p className="ga-muted">This template has no course assignments.</p>
      ) : offerings.status === 'loading' ? (
        <p role="status">Loading course and slot details…</p>
      ) : offerings.status === 'error' ? (
        <Feedback title="Course and slot details could not be loaded" onRetry={onRetry}>
          {assignmentError(offerings.error)}
        </Feedback>
      ) : offerings.status === 'success' && (
        <>
          <p className="ga-muted">{assignments.length} {assignments.length === 1 ? 'course' : 'courses'} · Slot occupancy reflects the latest loaded data.</p>
          <ul className="ga-courses">
            {assignments.map(assignment => {
              const offering = offerings.value.get(String(assignment.courseOfferingId));
              const course = offering?.courseId;
              const slots = new Map((offering?.slots ?? []).map(slot => [String(slot._id), slot]));
              return (
                <li key={assignment.courseOfferingId} className="ga-course">
                  <strong>{course?.courseCode ?? 'Code unavailable'}</strong>
                  <p>{course?.name ?? 'Course details unavailable'}{course?.creditHours != null && ` · ${course.creditHours} credits`}</p>
                  <ul className="ga-slots">
                    {(assignment.assignedSlotIds ?? []).map(slotId => {
                      const slot = slots.get(String(slotId));
                      if (!slot) return <li key={slotId} className="ga-muted">Slot details unavailable</li>;
                      const capacity = slot.maximumCapacity ?? slot.capacity;
                      const count = slot.assignedStudentCount;
                      return (
                        <li key={slotId} className="ga-slot">
                          <span>{slot.type} (G{slot.groupNumber}) · {weekdayLabel(slot.day)} {slot.startTime}–{slot.endTime}</span>
                          {capacity != null && count != null && (
                            <span className={count >= capacity ? 'ga-occupancy ga-occupancy--full' : 'ga-occupancy'}>
                              {count}/{capacity} occupied
                            </span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}

export default function StudentGroupAssignmentPage() {
  const { user } = useAuth();
  const receiptKey = `guc-standard-assignment:${user?.gucEmail ?? ''}`;
  const [params, setParams] = useSearchParams();
  const criteria = useMemo(() => readAssignmentCriteria(params), [params]);
  const terms = useAcademicTerms();
  const termId = criteria.termId || String(selectActiveAcademicTerm(terms.terms)?._id ?? terms.terms[0]?._id ?? '');
  const context = { ...criteria, termId };
  const key = contextKey(context);
  const term = terms.terms.find(item => String(item._id) === termId);
  const [receipt, setReceipt] = useState(() => readReceipt(receiptKey));
  const [stage, setStage] = useState(() => (readReceipt(receiptKey) ? 'results' : 'edit'));
  const [activeStep, setActiveStep] = useState(0);
  const [selection, setSelection] = useState({ key: '', students: [] });
  const selected = selection.key === key ? selection.students : emptyStudents;
  const [snapshot, setSnapshot] = useState(null);
  const [acknowledged, setAcknowledged] = useState(false);
  const [verifiedUncertain, setVerifiedUncertain] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [progressText, setProgressText] = useState('');
  const busy = useRef(false);
  const transition = useRef(null);
  const readyTransition = useRef(null);
  const completionToast = useRef(null);
  const [pending, setPending] = useState(null);
  const mounted = useRef(true);
  const heading = useRef(null);
  const reviewButton = useRef(null);
  const dialogContainer = useRef(null);

  // Mount the dialog at shell level so its portal inherits the active theme.
  const attachReview = useCallback(node => {
    dialogContainer.current = node?.closest('.guc-app-layout') ?? null;
  }, []);
  const locked = stage === 'checking' || stage === 'processing';
  const ready = Boolean(term && criteria.major && criteria.semester);
  const search = useDebouncedSearch(criteria.search);
  const options = useDirectoryResource(loadAssignmentOptions, 'normal-students', attempt);
  const templates = useDirectoryResource(loadAssignmentTemplates, termId || null, attempt);
  const studentKey = ready ? JSON.stringify({ search, major: criteria.major, currentSemester: criteria.semester, page: criteria.page }) : null;
  const directory = useDirectoryResource(loadAssignmentStudents, studentKey, attempt);
  const students = directory.status === 'success' ? directory.value.data : emptyStudents;
  const meta = directory.status === 'success' ? directory.value.meta : null;
  const loadingStudents = ready && (directory.status === 'loading' || search !== criteria.search);
  const groups = templates.status === 'success' ? templates.value.filter(item => item.publicationStatus === 'PUBLISHED' && String(item.academicTermId?._id ?? item.academicTermId) === termId && item.major === criteria.major && Number(item.semester) === Number(criteria.semester)) : [];
  const template = groups.find(item => String(item._id ?? item.id) === criteria.groupId);
  const offerings = useDirectoryResource(loadTermOfferings, template?.courseAssignments?.length ? termId : null, attempt);
  const refresh = () => setAttempt(value => value + 1);
  const incompatible = selected.filter(student => compatibilityIssues(student, template, context).length);
  const visibleIds = new Set(students.map(student => student.id));
  const hiddenCount = selected.filter(student => !visibleIds.has(student.id)).length;
  const isReassign = criteria.mode === 'reassign';
  const reviewDisabled = !ready || !selected.length || !template || incompatible.length > 0 || templates.status !== 'success' || locked;
  const disabledReason = !ready
    ? 'Choose a term, major and semester first.'
    : !selected.length
    ? 'Select at least one Normal Student.'
    : !template
    ? 'Choose a compatible published group.'
    : incompatible.length
    ? 'Resolve the incompatible selected students before reviewing.'
    : undefined;

  const transitionScope = JSON.stringify([key, criteria.groupId, criteria.search, criteria.page, activeStep]);
  const pendingResource = pending?.target === 1 ? templates : directory;
  const pendingStatus = pending?.target === 2 && loadingStudents ? 'loading' : pendingResource.status;
  const pendingError = pendingResource.error;

  const releaseTransition = useCallback(request => {
    if (transition.current !== request) return false;
    transition.current = null;
    readyTransition.current = null;
    if (mounted.current) setPending(null);
    return true;
  }, []);

  const cancelTransition = useCallback(request => {
    if (!request || !releaseTransition(request)) return;
    toast.dismiss(request.toastId);
    if (request.controller) {
      request.controller.abort();
      busy.current = false;
      if (mounted.current) setStage('edit');
    }
  }, [releaseTransition, setStage]);

  useEffect(() => {
    mounted.current = true;
    const protect = event => {
      if (busy.current) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', protect);
    return () => {
      mounted.current = false;
      if (completionToast.current !== null) toast.dismiss(completionToast.current);
      window.removeEventListener('beforeunload', protect);
    };
  }, []);

  useEffect(() => {
    if (stage === 'review' || stage === 'results') heading.current?.focus();
  }, [stage]);

  useEffect(() => () => cancelTransition(transition.current), [transitionScope, cancelTransition]);

  useEffect(() => {
    if (!pending || transition.current !== pending || readyTransition.current === pending) return;
    if (pendingStatus !== 'success' && pendingStatus !== 'error') return;

    const messages = FORWARD_TRANSITIONS[pending.target];
    if (pendingStatus === 'error') {
      queueMicrotask(() => {
        if (releaseTransition(pending)) {
          toast.dismiss(pending.toastId);
          setError(`${messages.error}. ${assignmentError(pendingError)}`);
        }
      });
      return;
    }

    readyTransition.current = pending;
    showStepTransitionToast({
      id: pending.toastId,
      title: messages.ready,
      nextStep: GROUP_STEPS[pending.target].label,
      duration: 1000,
      onContinue: () => {
        if (releaseTransition(pending)) setActiveStep(pending.target);
      },
      onCancel: () => cancelTransition(pending),
    });
  }, [pending, pendingStatus, pendingError, releaseTransition, cancelTransition]);

  function goToStep(index) {
    cancelTransition(transition.current);
    dismissCompletionToast();
    setActiveStep(index);
  }

  function dismissCompletionToast() {
    if (completionToast.current === null) return;
    toast.dismiss(completionToast.current);
    completionToast.current = null;
  }

  function continueTo(target, allowed) {
    if (!allowed || transition.current || busy.current) return;
    dismissCompletionToast();
    setError('');
    const messages = FORWARD_TRANSITIONS[target];
    const status = target === 1 ? templates.status : target === 2 && !loadingStudents ? directory.status : 'loading';
    if (target === 3 || status === 'success') {
      setActiveStep(target);
      completionToast.current = showStepTransitionToast({ phase: 'complete', title: messages.ready });
      return;
    }

    const request = { target };
    transition.current = request;
    if (status === 'error') refresh();
    request.toastId = showStepTransitionToast({
      phase: 'loading',
      title: messages.loading,
      description: messages.description,
      onCancel: () => cancelTransition(request),
    });
    setPending(request);
  }

  function update(field, value) {
    if (busy.current) return;
    cancelTransition(transition.current);
    setError('');
    setParams(
      current => {
        const next = new URLSearchParams(current);
        next.set('termId', termId);
        if (value === '') next.delete(field);
        else next.set(field, String(value));
        if (field !== 'page') next.delete('page');
        if (['termId', 'major', 'semester', 'mode'].includes(field)) next.delete('groupId');
        return next;
      },
      { replace: field === 'search' }
    );
  }

  function resetFilters() {
    if (busy.current) return;
    cancelTransition(transition.current);
    setParams({ mode: criteria.mode, ...(termId ? { termId } : {}) });
    setSelection({ key: '', students: [] });
    setError('');
  }

  function selectStudents(ids) {
    if (busy.current) return;
    if (ids.length > MAX_SELECTION) {
      setError('Select up to 100 students per operation. Your existing selection was kept.');
      return;
    }
    const known = new Map([...selected, ...students].map(student => [student.id, student]));
    setSelection({ key, students: ids.map(id => known.get(id)).filter(Boolean) });
    setError('');
  }

  async function review() {
    if (busy.current || transition.current || reviewDisabled) return;
    dismissCompletionToast();
    const request = { controller: new AbortController() };
    transition.current = request;
    busy.current = true;
    setStage('checking');
    setError('');
    request.toastId = showStepTransitionToast({
      phase: 'loading',
      title: 'Checking selection',
      description: 'Checking the latest published group and student compatibility. No schedules are being changed.',
      onCancel: () => cancelTransition(request),
    });

    let operation;
    try {
      operation = freezeOperation(context, term, template, selected);
      await preflightAssignment(
        operation,
        AbortSignal.any([request.controller.signal, AbortSignal.timeout(30000)])
      );
    } catch (failure) {
      if (releaseTransition(request)) {
        busy.current = false;
        toast.dismiss(request.toastId);
        setError(assignmentError(failure));
        setStage('edit');
        refresh();
      }
      return;
    }
    if (!releaseTransition(request)) return;
    busy.current = false;
    setSnapshot(operation);
    setAcknowledged(false);
    setStage('review');
    completionToast.current = showStepTransitionToast({
      id: request.toastId,
      phase: 'complete',
      title: 'Review is ready',
      description: operation.mode === 'reassign'
        ? 'No schedules will change until you confirm the reassignment.'
        : 'No schedules will change until you confirm the assignment.',
    });
  }

  async function confirm() {
    if (busy.current || !snapshot || !acknowledged || stage !== 'review') return;
    busy.current = true;
    setConfirmOpen(false);
    setStage('processing');
    setError('');
    setProgressText('Rechecking students and the published group…');
    let started = false;
    const initial = {
      snapshot,
      inProgress: true,
      results: snapshot.students.map(student => ({
        student,
        status: 'pending',
        message: 'Waiting to be processed.',
      })),
    };
    try {
      sessionStorage.setItem(receiptKey, JSON.stringify(initial));
      setReceipt(initial);
      await preflightAssignment(snapshot, AbortSignal.timeout(30000));
      if (!mounted.current) return;
      started = true;
      const publish = results => {
        const current = JSON.parse(sessionStorage.getItem(receiptKey));
        if (current?.snapshot?.operationId !== snapshot.operationId) {
          throw new Error('The operation receipt changed. Processing stopped.');
        }
        const next = { snapshot, results, inProgress: true };
        sessionStorage.setItem(receiptKey, JSON.stringify(next));
        if (mounted.current) {
          setReceipt(next);
          setProgressText(
            `${results.filter(result => !['pending', 'sending'].includes(result.status)).length} of ${results.length} students processed. Do not repeat this operation.`
          );
        }
      };
      const completed = await runAssignmentBatch(snapshot, {
        assign: sendAssignment,
        publish,
        shouldContinue: () => mounted.current,
      });
      const finalReceipt = { snapshot, ...completed, inProgress: false };
      const current = JSON.parse(sessionStorage.getItem(receiptKey));
      if (current?.snapshot?.operationId === snapshot.operationId) {
        sessionStorage.setItem(receiptKey, JSON.stringify(finalReceipt));
      }
      if (mounted.current) {
        setReceipt(finalReceipt);
        setStage('results');
        setVerifiedUncertain(false);
      }
    } catch (failure) {
      if (!started) {
        try {
          if (JSON.parse(sessionStorage.getItem(receiptKey))?.snapshot?.operationId === snapshot.operationId) {
            sessionStorage.removeItem(receiptKey);
          }
        } catch {
          /* Display the read/storage error below. */
        }
        if (mounted.current) {
          setReceipt(null);
          setStage('edit');
          setError(
            `No assignment was sent. ${assignmentError(failure)} If receipt storage is unavailable, enable session storage before continuing.`
          );
          setAttempt(value => value + 1);
        }
      } else if (mounted.current) {
        setReceipt(readReceipt(receiptKey));
        setStage('results');
        setError('The operation was interrupted. Verify any uncertain outcomes before attempting another assignment.');
      }
    } finally {
      busy.current = false;
    }
  }

  function startAnother() {
    if (busy.current) return;
    try {
      sessionStorage.removeItem(receiptKey);
    } catch {
      setError('The operation receipt could not be cleared. Enable session storage before starting another operation.');
      return;
    }
    setReceipt(null);
    setSnapshot(null);
    setSelection({ key, students: [] });
    setAcknowledged(false);
    setVerifiedUncertain(false);
    setStage('edit');
    setActiveStep(0);
    setAttempt(value => value + 1);
    setError('');
    update('groupId', '');
  }

  const columns = [
    { key: 'studentNumber', label: 'Student ID', render: student => <strong>{student.studentNumber}</strong> },
    {
      key: 'fullName',
      label: 'Normal Student',
      render: student => (
        <span className="ga-student-name">
          <strong>{student.fullName}</strong>
          <small>{student.gucEmail}</small>
        </span>
      ),
    },
    { key: 'major', label: 'Major' },
    { key: 'currentSemester', label: 'Semester' },
    {
      key: 'academicStanding',
      label: 'Academic standing',
      render: student => student.academicStanding?.replaceAll('_', ' ') || '—',
    },
    {
      key: 'termStatus',
      label: 'Term assignment',
      render: () => (
        <span className="ga-validation-note">
          Requires verification<small>Current group unavailable</small>
        </span>
      ),
    },
    {
      key: 'compatibility',
      label: 'Group compatibility',
      render: student => {
        if (!template) return <span className="ga-muted">Choose a group to compare</span>;
        const issues = compatibilityIssues(student, template, context);
        return issues.length ? (
          <span className="ga-incompatible">{issues.join(' ')}</span>
        ) : (
          <span className="ga-match">
            Major & semester match<small>Capacity and schedule checks remain</small>
          </span>
        );
      },
    },
  ];

  const results = receipt?.results ?? [];
  const uncertainCount = results.filter(result => ['uncertain', 'sending'].includes(result.status)).length;
  const operation = receipt?.snapshot ?? snapshot;

  const currentStepTitle =
    stage === 'results'
      ? 'Assignment Results & Operation Receipt'
      : stage === 'review'
      ? 'Review & Confirm Assignment'
      : GROUP_STEPS[activeStep].title;

  const currentStepDesc =
    stage === 'results'
      ? 'Review individual assignment outcomes and verify any uncertain schedules.'
      : stage === 'review'
      ? 'Inspect preflight compatibility checks and confirm schedule changes.'
      : GROUP_STEPS[activeStep].description;

  const currentStepEyebrow =
    stage === 'results'
      ? 'Workflow Complete'
      : stage === 'review'
      ? 'Step 4 of 4'
      : `Step ${activeStep + 1} of ${GROUP_STEPS.length}`;

  const progressStep = stage === 'results' ? GROUP_STEPS.length : activeStep;

  return (
    <main className="ga-page">
      <AdvisorPageHeader
        eyebrow="COORDINATOR · SCHEDULE OPERATIONS"
        title="Student Group Assignment"
        description="Select Normal Students, choose a published group, and review every schedule change before confirming."
        action={
          <button
            type="button"
            onClick={refresh}
            className="group/button inline-flex shrink-0 items-center justify-center rounded-lg border border-border bg-background hover:bg-muted text-sm font-medium h-8 px-2.5 gap-1.5"
          >
            <RefreshCw size={15} />
            Refresh
          </button>
        }
      />

      <nav className="ga-workspace-links" aria-label="Coordinator workspace">
        <Link to="/coordinator/pending-work">← Coordinator workspace</Link>
        <Link to="/coordinator/students">Student Directory</Link>
      </nav>

      {/* TOP STEPPER WORKFLOW COMPONENT */}
      <section className="scheduling-stepper" aria-label="Group assignment workflow">
        <nav aria-label="Scheduling steps">
          <ol className="scheduling-stepper__list">
            {GROUP_STEPS.map((step, index) => {
              const isActive = index === progressStep;
              const isCompleted = index < progressStep;

              return (
                <li key={step.id} className="scheduling-stepper__item">
                  <button
                    type="button"
                    disabled={locked}
                    onClick={() => {
                      if (stage === 'review') {
                        setStage('edit');
                        setAcknowledged(false);
                      }
                      goToStep(index);
                    }}
                    className={[
                      'scheduling-stepper__button',
                      isActive ? 'is-active' : '',
                      isCompleted ? 'is-completed' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    aria-current={isActive ? 'step' : undefined}
                  >
                    <span className="scheduling-stepper__circle">
                      {isCompleted && !isActive ? <Check size={17} strokeWidth={2.5} /> : index + 1}
                    </span>
                    <span className="scheduling-stepper__label">{step.label}</span>
                  </button>

                  {index < GROUP_STEPS.length - 1 && (
                    <span
                      aria-hidden="true"
                      className={[
                        'scheduling-stepper__connector',
                        isCompleted ? 'is-completed' : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                    />
                  )}
                </li>
              );
            })}
          </ol>
        </nav>

        <div className="scheduling-stepper__current">
          <span className="scheduling-stepper__eyebrow">{currentStepEyebrow}</span>
          <h2>{currentStepTitle}</h2>
          <p>{currentStepDesc}</p>
        </div>
      </section>

      {error && <Feedback title="Please review this operation">{error}</Feedback>}

      {(stage === 'edit' || stage === 'checking') && (
        <fieldset disabled={locked} className="ga-editor">
          {/* STEP 1: TERM & COHORT */}
          <div className={activeStep === 0 ? 'ga-step-panel' : 'ga-step-panel is-hidden'}>
            <section className="ga-mode" aria-label="Assignment mode">
              <div>
                <h3>Schedule operation</h3>
              </div>
              <DirectoryTabs views={modes} selectedId={criteria.mode} onSelect={value => update('mode', value)} label="Assignment mode" />
              <p>
                {isReassign
                  ? 'Reassign Schedule replaces an existing standard schedule for the selected term with a different published group.'
                  : 'Assign Schedule is for students who do not already have a standard schedule for the selected term.'}
              </p>
            </section>

            <section className="ga-context" aria-label="Academic context">
              <header>
                <h3>Academic context</h3>
                <p>Changing mode, term, major or semester clears incompatible selection context.</p>
              </header>
              <div className="ga-context-fields">
                <div>
                  <label htmlFor="ga-term">Academic term</label>
                  <AcademicTermSelect
                    id="ga-term"
                    variant="field"
                    terms={terms.status === 'success' ? [{ _id: '', label: 'Select a term' }, ...terms.terms] : terms.terms}
                    value={termId}
                    disabled={terms.status !== 'success'}
                    placeholder={terms.status === 'loading' ? 'Loading terms…' : 'Select a term'}
                    onChange={value => update('termId', value)}
                  />
                </div>
                <div>
                  <label htmlFor="ga-faculty">Faculty</label>
                  <select id="ga-faculty" disabled aria-describedby="ga-faculty-note">
                    <option>Not available</option>
                  </select>
                  <small id="ga-faculty-note">Faculty filtering is unavailable.</small>
                </div>
                <div>
                  <label htmlFor="ga-major">Major</label>
                  <select id="ga-major" value={criteria.major} disabled={options.status !== 'success'} onChange={event => update('major', event.target.value)}>
                    <option value="">Select a major</option>
                    {(options.value?.data.majors ?? []).map(item => (
                      <option value={item.value} key={item.value}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="ga-semester">Semester</label>
                  <select id="ga-semester" value={criteria.semester} disabled={options.status !== 'success'} onChange={event => update('semester', event.target.value)}>
                    <option value="">Select a semester</option>
                    {(options.value?.data.semesters ?? []).map(item => (
                      <option value={item.value} key={item.value}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              {terms.status === 'error' && <Feedback title="Academic terms could not be loaded" onRetry={terms.retry}>{terms.error}</Feedback>}
              {options.status === 'error' && <Feedback title="Major and semester choices could not be loaded" onRetry={() => setAttempt(value => value + 1)}>{assignmentError(options.error)}</Feedback>}
            </section>

            <div className="ga-step-footer">
              <span className="ga-step-footer__info">
                {ready ? `✓ Cohort selected: ${criteria.major} · Semester ${criteria.semester}` : 'Select an academic term, major, and semester to continue.'}
              </span>
              <Button type="button" disabled={!ready || Boolean(pending)} onClick={() => continueTo(1, ready)}>
                Continue to Study Group (Step 2) →
              </Button>
            </div>
          </div>

          {/* STEP 2: STUDY GROUP TEMPLATE */}
          <div className={activeStep === 1 ? 'ga-step-panel' : 'ga-step-panel is-hidden'}>
            <section className="ga-group-picker-box" aria-label="Published study group selection">
              <div className="ga-group-action">
                <div>
                  <label htmlFor="ga-group">Published study group</label>
                  <select id="ga-group" value={criteria.groupId} onChange={event => update('groupId', event.target.value)} disabled={!ready || templates.status !== 'success'}>
                    <option value="">{templates.status === 'loading' ? 'Loading published groups…' : 'Choose a published group'}</option>
                    {groups.map(item => (
                      <option value={item._id ?? item.id} key={item._id ?? item.id}>
                        Group {item.studyGroupNumber} · {item.major} · Semester {item.semester} · Published
                      </option>
                    ))}
                  </select>
                  <small>{term ? `${term.academicYear} · ${term.season}` : 'Choose an academic term first.'}</small>
                </div>
              </div>
              {templates.status === 'error' && <Feedback title="Groups could not be loaded" onRetry={() => setAttempt(value => value + 1)}>{assignmentError(templates.error)}</Feedback>}
              {ready && templates.status === 'success' && !groups.length && (
                <p className="ga-selection-notice">
                  No published groups match this term, major and semester. Choose another academic context or ask the template owner to publish a compatible group.
                </p>
              )}
              {criteria.groupId && !template && templates.status === 'success' && (
                <p role="alert">The chosen group is unavailable in this context. Choose another published group.</p>
              )}
              {template && <CurriculumPreview template={template} offerings={offerings} onRetry={refresh} />}
            </section>

            <div className="ga-step-footer">
              <Button variant="outline" type="button" onClick={() => goToStep(0)}>
                ← Back to Cohort
              </Button>
              <div className="ga-footer-actions">
                <span className="ga-step-footer__info">
                  {template ? `✓ Selected: Group ${template.studyGroupNumber}` : 'Choose a published group template to continue.'}
                </span>
                <Button type="button" disabled={!template || Boolean(pending)} onClick={() => continueTo(2, Boolean(template))}>
                  Continue to Select Students (Step 3) →
                </Button>
              </div>
            </div>
          </div>

          {/* STEP 3: SELECT STUDENTS */}
          <div className={activeStep === 2 ? 'ga-step-panel' : 'ga-step-panel is-hidden'}>
            <div className="ga-policy-note">
              <ShieldCheck size={19} aria-hidden="true" />
              <div>
                <strong>Verify the term assignment before confirming.</strong>
                <p>Current groups and assigned/unassigned status are not available to Coordinators here. No student is labelled eligible on that basis. Capacity and schedule rules are checked when each assignment is processed.</p>
              </div>
            </div>

            {selection.key !== key && selection.students.length > 0 && (
              <p className="ga-selection-notice" role="status">
                Academic context changed. The previous selection was cleared.
              </p>
            )}

            <section className="ga-students" aria-label="Find and select students">
              <header>
                <div>
                  <h3>Normal Students</h3>
                </div>
                <span>
                  {meta ? `${meta.total} matching students` : 'Choose academic context'}
                  {selected.length > 0 && <> · <a href="#ga-selection-area">{selected.length} selected</a></>}
                </span>
              </header>

              <div className="ga-search-row">
                <DirectorySearch
                  id="ga-directory"
                  state={{ searchInput: criteria.search }}
                  dispatch={action => {
                    if (action.type === 'searchEdited') update('search', action.value);
                  }}
                />
                <Button variant="ghost" size="sm" onClick={resetFilters}>
                  Reset Filters
                </Button>
              </div>

              <p className="ga-active-filters">
                {term ? `${term.academicYear} · ${term.season}` : 'No term selected'} · {criteria.major || 'Choose major'} · {criteria.semester ? `Semester ${criteria.semester}` : 'Choose semester'}
              </p>

              {!ready ? (
                <div className="ga-start-state">
                  <UsersRound size={28} aria-hidden="true" />
                  <h3>Choose the academic context to find students</h3>
                  <p>Select a term, major and semester above. Assignment status still requires your verification.</p>
                </div>
              ) : loadingStudents ? (
                <DirectoryResultsSkeleton columns={columns.map(column => column.label)} loadingLabel="Loading Normal Students" />
              ) : directory.status === 'error' ? (
                <Feedback title="Students could not be loaded" onRetry={() => setAttempt(value => value + 1)}>
                  {assignmentError(directory.error)}
                </Feedback>
              ) : !students.length ? (
                <FilterResetEmptyState title="No matching Normal Students" description="Try another name, ID or email, or reset your filters." onReset={resetFilters} />
              ) : (
                <>
                  <p className="ga-table-help">Select All applies to this page only. Scroll horizontally to see every column.</p>
                  <StudentTable
                    columns={columns}
                    rows={students}
                    selectable
                    selectedIds={selected.map(student => student.id)}
                    onSelectionChange={selectStudents}
                    scrollLabel="Normal Student selection table. Scroll horizontally for all information."
                  />
                  <AdvisorDirectoryPagination
                    page={meta?.page ?? criteria.page}
                    pageSize={20}
                    total={meta?.total ?? 0}
                    onPageChange={value => update('page', value)}
                  />
                </>
              )}
            </section>

            <div className="ga-step-footer">
              <Button variant="outline" type="button" onClick={() => goToStep(1)}>
                ← Back to Study Group
              </Button>
              <div className="ga-footer-actions">
                <span className="ga-step-footer__info">
                  {selected.length > 0 ? `✓ ${selected.length} student${selected.length > 1 ? 's' : ''} selected` : 'Select at least one Normal Student to continue.'}
                </span>
                <Button type="button" disabled={!selected.length || incompatible.length > 0} onClick={() => continueTo(3, selected.length > 0 && !incompatible.length)}>
                  Continue to Review & Confirm (Step 4) →
                </Button>
              </div>
            </div>
          </div>

          {/* STEP 4: REVIEW & CONFIRM */}
          <div className={activeStep === 3 ? 'ga-step-panel' : 'ga-step-panel is-hidden'}>
            <section id="ga-selection-area" className="ga-action-area" aria-label="Selected students and published group">
              <div className="ga-selection-summary">
                <div>
                  <strong aria-live="polite">{selected.length} students selected</strong>
                  <p>{hiddenCount ? `${hiddenCount} selected outside this page or search.` : 'Selections stay with you across pages and searches.'}</p>
                </div>
                <Button variant="ghost" size="sm" disabled={!selected.length} onClick={() => setSelection({ key, students: [] })}>
                  Clear Selection
                </Button>
              </div>

              {selected.length > 0 && (
                <details className="ga-selected-list">
                  <summary>Review selected identities · {selected.length} students</summary>
                  <ul>
                    {selected.map(student => (
                      <li key={student.id}>
                        <span>
                          {student.fullName} <small>{student.studentNumber}</small>
                        </span>
                        <button
                          type="button"
                          aria-label={`Remove ${student.fullName} from selection`}
                          onClick={() => selectStudents(selected.filter(item => item.id !== student.id).map(item => item.id))}
                        >
                          Remove
                        </button>
                      </li>
                    ))}
                  </ul>
                </details>
              )}

              {template && incompatible.length > 0 && (
                <p role="alert" className="ga-incompatible">
                  {incompatible.length} selected students do not match this group. Remove them or choose the correct group.
                </p>
              )}

              <dl className="ga-operation-summary mt-4">
                <div>
                  <dt>Academic term</dt>
                  <dd>{term ? `${term.academicYear} · ${term.season}` : '—'}</dd>
                </div>
                <div>
                  <dt>Published group</dt>
                  <dd>{template ? `Group ${template.studyGroupNumber}` : '—'}</dd>
                </div>
                <div>
                  <dt>Academic cohort</dt>
                  <dd>{criteria.major || '—'} · Semester {criteria.semester || '—'}</dd>
                </div>
                <div>
                  <dt>Selected students</dt>
                  <dd>{selected.length}</dd>
                </div>
              </dl>
            </section>

            <div className="ga-step-footer ga-step-footer--review">
              <Button variant="outline" type="button" onClick={() => goToStep(2)}>
                ← Back to Select Students
              </Button>
              <Button
                ref={reviewButton}
                disabled={Boolean(reviewDisabled)}
                onClick={review}
                aria-describedby={disabledReason ? 'ga-review-guidance' : undefined}
              >
                {stage === 'checking' ? 'Checking selection…' : isReassign ? 'Review Reassignment' : 'Review Assignment'}
              </Button>
            </div>
            {disabledReason && <span className="sr-only" id="ga-review-guidance">{disabledReason}</span>}
          </div>
        </fieldset>
      )}

      {stage === 'review' && snapshot && (
        <section className="ga-review" aria-label="Review assignment" ref={attachReview}>
          <header>
            <h2 tabIndex={-1} ref={heading}>
              {snapshot.mode === 'reassign' ? 'Review Reassignment' : 'Review Assignment'}
            </h2>
            <p>
              {snapshot.mode === 'reassign'
                ? 'Existing standard schedule assignments will be replaced by the selected group’s published template.'
                : 'Processed schedules will be created from the selected group’s published template. An existing assignment could be replaced if a selected student is already assigned.'}
            </p>
          </header>

          <dl className="ga-operation-summary">
            <div>
              <dt>Academic term</dt>
              <dd>{snapshot.termLabel}</dd>
            </div>
            <div>
              <dt>Published group</dt>
              <dd>Group {snapshot.groupNumber}</dd>
            </div>
            <div>
              <dt>Academic group</dt>
              <dd>
                {snapshot.major} · Semester {snapshot.semester}
              </dd>
            </div>
            <div>
              <dt>Selected students</dt>
              <dd>{snapshot.students.length}</dd>
            </div>
          </dl>

          {template && templateFingerprint(template) === snapshot.fingerprint && (
            <CurriculumPreview template={template} offerings={offerings} onRetry={refresh} />
          )}

          <p className="ga-policy-note">
            Major, semester, Normal Student type and published template were checked. Current assignment status, current group, capacity and final eligibility are not confirmed by this review.
          </p>

          <p className="ga-table-help">Scroll horizontally to review every student detail on smaller screens.</p>

          <div className="ga-review-list" role="region" tabIndex={0} aria-label="All selected student identities">
            <table>
              <thead>
                <tr>
                  <th>Student ID</th>
                  <th>Student</th>
                  <th>Current group</th>
                  <th>Check status</th>
                </tr>
              </thead>
              <tbody>
                {snapshot.students.map(student => (
                  <tr key={student.id}>
                    <td>{student.studentNumber}</td>
                    <td>
                      {student.fullName}
                      <small>{student.gucEmail}</small>
                    </td>
                    <td>Unavailable</td>
                    <td>Requires server validation</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <label className="ga-acknowledgement">
            <input type="checkbox" checked={acknowledged} onChange={event => setAcknowledged(event.target.checked)} />
            <span>
              {snapshot.mode === 'reassign'
                ? `I have verified the current assignments for these students in ${snapshot.termLabel} and intend to replace them with Group ${snapshot.groupNumber}.`
                : `I have verified that these students do not already have a standard schedule for ${snapshot.termLabel}. I understand an existing assignment could otherwise be replaced.`}
            </span>
          </label>

          <div className="ga-confirm-row">
            <p>Students are processed individually. This operation is not all-or-nothing.</p>
            <Button
              variant="outline"
              type="button"
              className="ga-review-back"
              onClick={() => {
                setStage('edit');
                setActiveStep(3);
                setAcknowledged(false);
                requestAnimationFrame(() => reviewButton.current?.focus());
              }}
            >
              <ArrowLeft data-icon="inline-start" size={15} aria-hidden="true" />
              Back to selection summary
            </Button>
            <AlertDialog
              open={confirmOpen}
              onOpenChange={open => {
                if (!busy.current) setConfirmOpen(open);
              }}
            >
              <AlertDialogTrigger disabled={!acknowledged} render={<Button />}>
                {snapshot.mode === 'reassign' ? 'Confirm Reassignment' : 'Confirm Assignment'}
              </AlertDialogTrigger>
              <AlertDialogContent className="ga-confirm-dialog" portalContainer={dialogContainer}>
                <AlertDialogHeader>
                  <AlertDialogTitle>
                    {snapshot.mode === 'reassign' ? 'Replace these schedule assignments?' : 'Assign these schedules?'}
                  </AlertDialogTitle>
                  <AlertDialogDescription>
                    {snapshot.students.length} Normal Students · {snapshot.termLabel} · Group {snapshot.groupNumber}. Each successful request creates a processed schedule.{' '}
                    {snapshot.mode === 'reassign'
                      ? 'Existing assignments will be replaced.'
                      : 'Any existing standard assignment would also be replaced.'}
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Keep reviewing</AlertDialogCancel>
                  <AlertDialogAction onClick={confirm}>
                    {snapshot.mode === 'reassign' ? 'Reassign schedules' : 'Assign schedules'}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </section>
      )}

      {(stage === 'results' || stage === 'processing') && operation && (
        <section className="ga-results" aria-label="Assignment results">
          <header>
            <span className="ga-kicker">
              Operation receipt · {operation.mode === 'reassign' ? 'Reassignment' : 'Assignment'}
            </span>
            <h2 tabIndex={-1} ref={heading}>
              {stage === 'processing' ? 'Processing schedules' : 'Assignment results'}
            </h2>
            <p>
              {operation.termLabel} · {operation.major} · Semester {operation.semester} · Group {operation.groupNumber}
            </p>
          </header>

          {stage === 'processing' && (
            <p className="ga-progress" role="status" aria-live="polite">
              {progressText} Controls are locked. Leaving this page stops remaining requests; a request already sent may still complete.
            </p>
          )}

          {receipt?.interrupted && (
            <p role="alert" className="ga-selection-notice">
              An earlier operation was interrupted. Sending outcomes have been marked for verification; no requests were retried.
            </p>
          )}

          {receipt?.receiptProblem && (
            <p role="alert" className="ga-selection-notice">
              The receipt could not be updated. Processing stopped; verify any uncertain outcome before continuing.
            </p>
          )}

          <dl className="ga-result-totals" aria-label="Operation outcome counts">
            {[
              ['success', 'Successful'],
              ['failed', 'Confirmed failures'],
              ['uncertain', 'Need verification'],
              ['not_attempted', 'Not attempted'],
            ].map(([status, label]) => (
              <div key={status}>
                <dt>{label}</dt>
                <dd>
                  {
                    results.filter(
                      result =>
                        result.status === status ||
                        (status === 'uncertain' && result.status === 'sending' && stage !== 'processing')
                    ).length
                  }
                </dd>
              </div>
            ))}
          </dl>

          <p className="ga-table-help">Scroll horizontally to read every outcome and next step on smaller screens.</p>

          <div className="ga-review-list" role="region" tabIndex={0} aria-label="Individual student outcomes">
            <table>
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Outcome</th>
                  <th>Details</th>
                  <th>Next step</th>
                </tr>
              </thead>
              <tbody>
                {results.map(result => (
                  <tr key={result.student.id}>
                    <td>
                      <strong>{result.student.fullName}</strong>
                      <small>{result.student.studentNumber}</small>
                    </td>
                    <td>
                      <span className={`ga-result-status ga-result-status--${result.status}`}>
                        {result.status === 'success' ? (
                          <CheckCircle2 size={15} aria-hidden="true" />
                        ) : ['uncertain', 'failed'].includes(result.status) ? (
                          <AlertCircle size={15} aria-hidden="true" />
                        ) : null}
                        {resultLabels[result.status]}
                      </span>
                    </td>
                    <td>
                      {result.message}
                      {result.status === 'success' && (
                        <small>
                          Group {result.groupNumber ?? operation.groupNumber} · Processed schedule
                          {result.version != null && ` · Version ${result.version}`}
                        </small>
                      )}
                      {result.status === 'uncertain' && (
                        <small>
                          Ask an authorized schedule viewer to verify the current term schedule before attempting another assignment. Never retry solely because a response was interrupted.
                        </small>
                      )}
                    </td>
                    <td>
                      <Link to={`/coordinator/students/${encodeURIComponent(result.student.id)}`} target="_blank" rel="noopener noreferrer">
                        View Profile ↗
                      </Link>
                      <small>Opens in a new tab; this receipt stays open.</small>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {stage === 'results' && (
            <div className="ga-next-actions">
              {uncertainCount > 0 && (
                <label className="ga-acknowledgement">
                  <input
                    type="checkbox"
                    checked={verifiedUncertain}
                    onChange={event => setVerifiedUncertain(event.target.checked)}
                  />
                  <span>
                    I understand that uncertain outcomes must be verified before any student is assigned again. Starting another operation does not retry them.
                  </span>
                </label>
              )}
              <Button disabled={uncertainCount > 0 && !verifiedUncertain} onClick={startAnother}>
                Assign another group
              </Button>
              <Link to="/coordinator/pending-work">Return to Coordinator workspace →</Link>
            </div>
          )}
        </section>
      )}
    </main>
  );
}
