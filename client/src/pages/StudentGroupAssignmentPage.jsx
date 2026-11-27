import { SkeletonRows, SkeletonText } from '@/components/shared/ApprovedSkeletons.jsx';
import AcademicTermSelect from '../components/ui/AcademicTermSelect.jsx';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useNavigationType, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { showStepTransitionToast } from '../components/shared/StepTransitionToast.jsx';
import {
  UsersRound,
  ArrowLeft,
  CalendarDays,
  LoaderCircle,
  UserPlus,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Plus,
  RefreshCw,
} from 'lucide-react';
import AdvisorPageHeader from '../components/advising/AdvisorPageHeader.jsx';
import DirectoryTabs from '../components/advising/DirectoryTabs.jsx';
import DirectorySearch from '../components/advising/DirectorySearch.jsx';
import DirectoryFilters from '../components/advising/DirectoryFilters.jsx';
import DirectorySort from '../components/advising/DirectorySort.jsx';
import StudentTable from '../components/advising/StudentTable.jsx';
import AdvisorDirectoryPagination from '../components/advising/AdvisorDirectoryPagination.jsx';
import { DirectoryResultsSkeleton } from '../features/advising-directory/DirectorySkeletons.jsx';
import { Button } from '../components/ui/button.jsx';
import { Select, SelectTrigger, SelectContent, SelectItem } from '../components/ui/select.jsx';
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
import { assignmentReceiptKey, readAssignmentReceipt } from '../features/student-group-assignment/receiptNavigation.js';
import { useAuth } from '../context/useAuth.js';
import {
  MAX_SELECTION,
  assignmentError,
  compatibilityIssues,
  scheduleEligibilityIssue,
  contextKey,
  freezeOperation,
  readAssignmentCriteria,
  runAssignmentBatch,
  templateFingerprint,
} from '../features/student-group-assignment/assignmentWorkflow.js';
import {
  loadAssignmentOptions,
  loadAssignmentAvailability,
  loadAssignmentGroupAvailability,
  loadAssignmentStudents,
  loadAssignmentTemplates,
  preflightAssignment,
  sendAssignment,
} from '../features/student-group-assignment/assignmentApi.js';

import { compatibleTemplateDrafts, matchesAssignmentCohort, readAssignmentRecovery } from '../features/student-group-assignment/templateRecovery.js';
import { getStandardScheduleAvailability, getStandardScheduleStatuses } from '../api/studentGroupAssignments.js';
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
    label: 'Academic Details',
    title: 'Choose an Operation and Academic Details',
    description: 'Choose whether to assign or reassign, then select the academic term, major, and semester.',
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
    description: 'Review the academic details and selected students, check eligibility, and confirm the assignment.',
  },
];

const FORWARD_TRANSITIONS = {
  1: {
    loading: 'Preparing study groups',
    description: 'Loading published study groups for the selected term, major, and semester…',
    ready: 'Study groups are ready',
    error: 'Groups could not be loaded',
  },
  2: { ready: 'Student selection is ready' },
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

const STUDENT_FILTER_FIELDS = [
  ['academicStanding', 'Academic standing', 'All Standings'],
  ['eligibility', 'Eligibility', 'All Students'],
];

const STUDENT_FILTER_OPTIONS = {
  academicStanding: [
    { value: 'good_academic_standing', label: 'Good Standing' },
    { value: 'probation', label: 'Probation' },
  ],
  eligibility: [
    { value: 'ELIGIBLE', label: 'Eligible for Review' },
    { value: 'INELIGIBLE', label: 'Ineligible' },
  ],
};

const STUDENT_SORT_OPTIONS = [
  { value: 'student-number', label: 'Student number' },
  { value: 'name-asc', label: 'Student Name (A–Z)' },
  { value: 'name-desc', label: 'Student Name (Z–A)' },
];

function useDebouncedSearch(value) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), 250);
    return () => clearTimeout(timer);
  }, [value]);
  return settled;
}

function Feedback({ title, children, onRetry, retryLabel = 'Try again' }) {
  return (
    <div className="ga-feedback" role="alert">
      <strong>{title}</strong>
      <p>{children}</p>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry}>
          {retryLabel}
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

function CoursePreview({ assignment, offering }) {
  const course = offering?.courseId;
  const slots = new Map((offering?.slots ?? []).map(slot => [String(slot._id), slot]));
  return (
    <>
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
    </>
  );
}

function CourseCarousel({ assignments, offerings }) {
  const id = useId();
  const [selected, setSelected] = useState(0);
  const last = assignments.length - 1;
  const current = Math.min(selected, last);
  const assignment = assignments[current];
  const getOffering = item => offerings.get(String(item.courseOfferingId));
  const tabs = useRef(null);

  function moveTab(event, index) {
    const key = event.key;
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(key)) return;
    event.preventDefault();
    const next = key === 'Home' ? 0 : key === 'End' ? last
      : (index + (key === 'ArrowRight' ? 1 : last)) % assignments.length;
    setSelected(next);
    tabs.current.children[next].focus();
  }

  return (
    <div className="ga-course-carousel">
      <div className="ga-course-tabs" role="tablist" aria-label="Courses" ref={tabs}>
        {assignments.map((item, index) => (
          <button key={item.courseOfferingId} type="button" role="tab" id={`${id}-tab-${index}`}
            aria-selected={index === current} aria-controls={`${id}-course-${index}`}
            tabIndex={index === current ? 0 : -1}
            onClick={() => setSelected(index)} onKeyDown={event => moveTab(event, index)}>
            {getOffering(item)?.courseId?.courseCode ?? `Course ${index + 1}`}
          </button>
        ))}
      </div>
      {assignments.map((item, index) => (
        <article key={item.courseOfferingId} className="ga-course" role="tabpanel"
          id={`${id}-course-${index}`} aria-labelledby={`${id}-tab-${index}`}
          hidden={index !== current} tabIndex={index === current ? 0 : undefined}>
          {index === current && <CoursePreview assignment={assignment} offering={getOffering(assignment)} />}
        </article>
      ))}
      <div className="ga-course-navigation">
        <Button type="button" variant="outline" className="ga-course-previous" disabled={current === 0}
          onClick={() => setSelected(current - 1)}>
          <ChevronLeft aria-hidden="true" /> Previous
        </Button>
        <div className="ga-course-position">
          <span role="status">Course {current + 1} of {assignments.length}</span>
          {last > 0 && (
            <div className="ga-course-dots" role="group" aria-label="Select a course by position">
              {assignments.map((item, index) => (
                <button key={item.courseOfferingId} type="button" aria-label={`Show course ${index + 1}`}
                  aria-current={index === current ? 'true' : undefined} onClick={() => setSelected(index)} />
              ))}
            </div>
          )}
        </div>
        <Button type="button" className="ga-course-next" disabled={current === last}
          onClick={() => setSelected(current + 1)}>
          Next <ChevronRight aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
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
        <SkeletonRows count={Math.min(assignments.length, 3)} variant="card" label="Loading course and slot details" />
      ) : offerings.status === 'error' ? (
        <Feedback title="Course and slot details could not be loaded" onRetry={onRetry}>
          {assignmentError(offerings.error)}
        </Feedback>
      ) : offerings.status === 'success' && (
        <>
          <p className="ga-muted">{assignments.length} {assignments.length === 1 ? 'course' : 'courses'} · Slot occupancy reflects the latest loaded data.</p>
          <CourseCarousel assignments={assignments} offerings={offerings.value} />
        </>
      )}
    </section>
  );
}

function SelectionConfirmation({ trigger, title, description, cancelLabel, actionLabel, onConfirm, finalFocus, portalContainer }) {
  const triggerRef = useRef(null);
  const [open, setOpen] = useState(false);
  const confirmed = useRef(false);
  return (
    <AlertDialog open={open} onOpenChange={next => {
      if (next) confirmed.current = false;
      setOpen(next);
    }}>
      <AlertDialogTrigger ref={triggerRef} render={trigger} />
      <AlertDialogContent className="ga-confirm-dialog" portalContainer={portalContainer}
        finalFocus={() => triggerRef.current?.isConnected && !triggerRef.current.disabled ? triggerRef.current : finalFocus()}>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{cancelLabel}</AlertDialogCancel>
          <AlertDialogAction onClick={() => {
            if (confirmed.current) return;
            confirmed.current = true;
            setOpen(false);
            onConfirm();
          }}>{actionLabel}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function AssignmentSelect({ id, label, options = [], value, onChange, disabled, invalid, placeholder, describedBy }) {
  const item = options.find(option => String(option.value) === value);
  return (
    <Select value={item ? value : null} onValueChange={next => { if (next !== null) onChange?.(next); }} disabled={disabled}>
      <SelectTrigger id={id} aria-label={label} aria-invalid={invalid || undefined} aria-describedby={describedBy}
        className="acl-academic-term-field-trigger ga-select-trigger w-full min-w-0">
        <span className="acl-academic-term-value min-w-0 truncate" title={item?.label}>{item?.label ?? placeholder}</span>
      </SelectTrigger>
      <SelectContent className="acl-academic-term-dropdown ga-winter-options" align="start" sideOffset={6} alignItemWithTrigger={false}>
        {options.map(option => (
          <SelectItem key={option.value} value={String(option.value)} className="acl-academic-term-option">
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function StudentAvailability({ availability, mode, retry, changeMode }) {
  if (availability.status === 'loading') return <div role="status" aria-busy="true" aria-label="Checking eligible students" className="space-y-2"><span className="sr-only">Checking eligible students</span><SkeletonText lines={2} /></div>;
  if (availability.status === 'error') return <Feedback title="Unable to check student availability." onRetry={retry} />;
  if (availability.status !== 'success') return null;

  const counts = availability.value;
  if (!counts.matching) return (
    <Feedback title="No matching Normal Students">
      There are no Normal Students matching your selected academic details.<br />
      Choose a different major or semester before continuing.
    </Feedback>
  );
  const eligible = counts[mode];
  if (eligible > 0) return (
    <div className="ga-availability-success" role="status">
      <CheckCircle2 size={20} aria-hidden="true" />
      <div><strong>{eligible} eligible Normal {eligible === 1 ? 'Student' : 'Students'} found</strong>
        <p>{eligible === 1 ? 'This student matches' : 'These students match'} your academic details and {eligible === 1 ? 'is' : 'are'} eligible for {mode === 'assign' ? 'schedule assignment' : 'schedule reassignment'}.</p>
      </div>
    </div>
  );

  const alternate = mode === 'assign' ? 'reassign' : 'assign';
  const description = !counts[alternate]
    ? 'Matching students have non-standard schedules for this term. Change the academic details to find eligible students.'
    : mode === 'assign'
      ? `${counts.reassign} matching Normal ${counts.reassign === 1 ? 'Student already has' : 'Students already have'} a standard schedule for this term.`
      : `${counts.assign} matching Normal ${counts.assign === 1 ? 'Student has' : 'Students have'} no schedule for this term.`;
  return (
    <div className="ga-feedback" role="status">
      <strong>{mode === 'assign' ? 'No eligible students for assignment' : 'No eligible students for reassignment'}</strong>
      <p>{description}</p>
      {counts[alternate] > 0 && (
        <Button type="button" variant="outline" onClick={() => changeMode(alternate)}>
          {alternate === 'assign' ? 'Switch to Assign Schedule' : 'Switch to Reassign Schedule'}
        </Button>
      )}
    </div>
  );
}

function TemplateRecovery({ cohort, drafts, onChangeContext, onAvailabilityChanged, replacementFor }) {
  const navigate = useNavigate();
  const request = useRef(null);
  const [checking, setChecking] = useState(false);
  const [availabilityFailed, setAvailabilityFailed] = useState(false);
  useEffect(() => () => request.current?.abort(), []);

  async function openTemplateEditor() {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setChecking(true);
    setAvailabilityFailed(false);
    try {
      const counts = await getStandardScheduleAvailability({ ...cohort, groupId: replacementFor }, controller.signal);
      if (controller.signal.aborted) return;
      if (replacementFor ? !counts.sameGroup || counts.reassign !== 0 : !counts[cohort.mode]) {
        onAvailabilityChanged();
        return;
      }
      navigate('/coordinator/standard-schedule-templates', {
        state: { assignmentRecovery: cohort, draftId: draft ? String(draft._id) : undefined, replacementFor },
      });
    } catch {
      if (!controller.signal.aborted) setAvailabilityFailed(true);
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setChecking(false);
    }
  }

  const [expanded, setExpanded] = useState(false);
  const [draftId, setDraftId] = useState('');
  const toggle = useRef(null);
  const draft = drafts.find(item => String(item._id) === draftId) ?? drafts[0];
  const actionLabel = checking ? 'Checking eligible students...' : availabilityFailed ? 'Try again'
    : draft ? `Complete or update Group ${draft.studyGroupNumber}` : 'Create schedule template';

  if (replacementFor) {
    return <Button type="button" className="ga-template-primary" disabled={checking} onClick={openTemplateEditor}>
      {!draft && !checking && !availabilityFailed && <Plus aria-hidden="true" />}
      {actionLabel}
    </Button>;
  }

  const steps = [
    ['Create or update a schedule template.', 'Add a compatible study group, course offerings and their required slots.'],
    ['Ensure the template is published.', 'Only published templates are available for student assignment.'],
    ['Return to Student Group Assignment.', 'Select the newly available study group and continue to Step 3.'],
  ];

  return (
    <div className="ga-selection-notice">
      <p role="status">No published groups match this term, major and semester. Change the academic details or publish a compatible template.</p>
      <div className="ga-footer-actions">
        <Button variant="outline" type="button" onClick={onChangeContext}>Change academic details</Button>
        <Button ref={toggle} type="button" className="ga-template-toggle" disabled={checking} aria-expanded={expanded} aria-controls="ga-template-guidance" onClick={() => setExpanded(open => !open)}>
          Manage schedule templates
          {expanded ? <ChevronUp aria-hidden="true" /> : <ChevronDown aria-hidden="true" />}
        </Button>
      </div>
      <section id="ga-template-guidance" className="ga-template-guidance" aria-labelledby="ga-template-guidance-title" hidden={!expanded}>
        <h3 id="ga-template-guidance-title">What to do next</h3>
        <p>Complete these steps to make a study group available for assignment.</p>
        <dl className="ga-template-context">
          <div><dt>Academic term</dt><dd>{cohort.termLabel}</dd></div>
          <div><dt>Major</dt><dd>{cohort.major}</dd></div>
          <div><dt>Semester</dt><dd>{cohort.semester}</dd></div>
        </dl>
        <ol className="ga-template-steps" role="list">
          {steps.map(([title, description], index) => (
            <li key={title}><span aria-hidden="true">{index + 1}</span><div><strong>{title}</strong><p>{description}</p></div></li>
          ))}
        </ol>
        {drafts.length > 1 && (
          <div className="ga-template-draft">
            <label htmlFor="ga-recovery-draft">Choose a compatible draft</label>
            <AssignmentSelect id="ga-recovery-draft" label="Choose a compatible draft" value={String(draft._id)}
              onChange={setDraftId} disabled={checking}
              options={drafts.map(item => ({ value: item._id, label: `Group ${item.studyGroupNumber}` }))} />
          </div>
        )}
        {availabilityFailed && <p role="alert">Unable to check student availability.</p>}
        <div className="ga-footer-actions">
          <Button type="button" className="ga-template-primary" disabled={checking} onClick={openTemplateEditor}>
            {!draft && !checking && !availabilityFailed && <Plus aria-hidden="true" />}
            {actionLabel}
          </Button>
          <Button type="button" variant="ghost" disabled={checking} onClick={() => { setExpanded(false); toggle.current?.focus(); }}>Close guidance</Button>
        </div>
      </section>
    </div>
  );
}

export default function StudentGroupAssignmentPage() {
  const { user } = useAuth();
  const receiptKey = assignmentReceiptKey(user);
  const [params, setParams] = useSearchParams();
  const { state: locationState, hash, pathname, search: locationSearch } = useLocation();
  const resumedRecovery = useRef(false);
  const checkedReturnedTemplate = useRef(false);
  const [returnedTemplateId, setReturnedTemplateId] = useState(null);
  const criteria = useMemo(() => readAssignmentCriteria(params), [params]);
  const terms = useAcademicTerms();
  const termId = criteria.termId || String(selectActiveAcademicTerm(terms.terms)?._id ?? terms.terms[0]?._id ?? '');
  const context = { ...criteria, termId };
  const key = contextKey(context);
  const term = terms.terms.find(item => String(item._id) === termId);
  const [receipt, setReceipt] = useState(() => readAssignmentReceipt(receiptKey));
  const [stage, setStage] = useState(() => (readAssignmentReceipt(receiptKey) ? 'results' : 'edit'));
  const [activeStep, setActiveStep] = useState(0);
  const studentSection = useRef(null);
  useEffect(() => {
    if (activeStep === 2) {
      studentSection.current?.querySelector('.guc-reference-table-scroll')?.scrollTo(0, 0);
    }
  }, [activeStep]);
  const [selection, setSelection] = useState({ key: '', students: [] });
  const selected = selection.key === key ? selection.students : emptyStudents;
  const [snapshot, setSnapshot] = useState(null);
  const [acknowledged, setAcknowledged] = useState(false);
  const [verifiedUncertain, setVerifiedUncertain] = useState(false);
  const [currentAssignments, setCurrentAssignments] = useState(null);
  const [checkingOutcomes, setCheckingOutcomes] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState('');
  const [failedTransition, setFailedTransition] = useState(null);
  const [reviewFailure, setReviewFailure] = useState(false);
  const [eligibilityProblems, setEligibilityProblems] = useState([]);
  const [attempt, setAttempt] = useState(0);
  const [availabilityAttempt, setAvailabilityAttempt] = useState(0);
  const [studentAttempt, setStudentAttempt] = useState(0);
  const [checkingBeforeSend, setCheckingBeforeSend] = useState(false);
  const [animateSuccess, setAnimateSuccess] = useState(false);
  const [studentFilters, setStudentFilters] = useState({ academicStanding: '', eligibility: '' });
  const [studentSort, setStudentSort] = useState('student-number');
  const busy = useRef(false);
  const transition = useRef(null);
  const completionToast = useRef(null);
  const [pending, setPending] = useState(null);
  const mounted = useRef(true);
  const heading = useRef(null);
  const reviewButton = useRef(null);
  const dialogContainer = useRef(null);
  const selectionPortal = useRef(null);
  const attachAssignment = useCallback(node => {
    selectionPortal.current = node?.closest('.guc-app-layout') ?? null;
  }, []);
  const selectionHeading = useRef(null);
  const selectionDetails = useRef(null);

  // Mount the dialog at shell level so its portal inherits the active theme.
  const attachReview = useCallback(node => {
    dialogContainer.current = node?.closest('.guc-app-layout') ?? null;
  }, []);
  const locked = stage === 'checking' || stage === 'processing';
  const search = useDebouncedSearch(criteria.search);
  const options = useDirectoryResource(loadAssignmentOptions, 'normal-students', attempt);
  const majors = options.value?.data.majors ?? [];
  const semesters = options.value?.data.semesters ?? [];
  const fields = {
    term: terms.status === 'success' && !term,
    major: options.status === 'success' && !majors.some(item => String(item.value) === criteria.major),
    semester: options.status === 'success' && !semesters.some(item => String(item.value) === criteria.semester),
  };
  const ready = terms.status === 'success' && options.status === 'success' && !Object.values(fields).some(Boolean);
  const availability = useDirectoryResource(loadAssignmentAvailability, ready ? key : null, availabilityAttempt);
  const hasEligibleStudents = availability.status === 'success' && availability.value[criteria.mode] > 0;
  const contextGuidance = terms.status === 'error' || options.status === 'error'
    ? 'Retry loading the academic details to continue.'
    : terms.status !== 'success' || options.status !== 'success'
    ? 'Loading academic terms, majors, and semesters…'
    : 'Choose a valid academic term, major and semester to continue.';
  const templates = useDirectoryResource(loadAssignmentTemplates, termId || null, attempt);
  const groups = templates.status === 'success' ? templates.value.filter(item => item.publicationStatus === 'PUBLISHED' && matchesAssignmentCohort(item, context)) : [];
  const template = groups.find(item => String(item._id ?? item.id) === criteria.groupId);
  const publishedOnReturn = Boolean(template && criteria.groupId === returnedTemplateId);
  const studentRevision = `${attempt}:${studentAttempt}`;
  const activeFilters = activeStep >= 2 ? studentFilters : null;
  const eligibilityFilter = activeFilters?.eligibility;
  const filtersApplied = Boolean(activeFilters?.academicStanding || eligibilityFilter);
  const studentKey = ready && (hasEligibleStudents || activeStep >= 2) ? JSON.stringify({
    termId, search: activeStep === 1 ? '' : search, major: criteria.major, currentSemester: criteria.semester,
    page: activeStep === 1 ? 1 : eligibilityFilter ? undefined : criteria.page,
    academicStanding: activeFilters?.academicStanding || undefined, allPages: Boolean(eligibilityFilter),
    groupId: template ? criteria.groupId : '', mode: criteria.mode,
  }) : null;
  const directory = useDirectoryResource(loadAssignmentStudents, studentKey, studentRevision);
  const rosterStudents = directory.status === 'success' ? directory.value.data : emptyStudents;
  const rosterMeta = directory.status === 'success' ? directory.value.meta : null;
  const loadingStudents = ready && (hasEligibleStudents || activeStep >= 2) && (directory.status === 'loading' || activeStep !== 1 && search !== criteria.search);
  const groupKey = ready && template && activeStep >= 1
    ? JSON.stringify([criteria.mode, termId, criteria.major, criteria.semester, criteria.groupId])
    : null;
  const groupAvailability = useDirectoryResource(loadAssignmentGroupAvailability, groupKey, studentRevision);
  const groupCounts = groupAvailability.status === 'success' ? groupAvailability.value : null;
  const noMatchingStudents = groupCounts?.matching === 0 || rosterMeta?.total === 0;
  const groupCheckFailed = directory.status === 'error' || groupAvailability.status === 'error';
  const groupCheckComplete = Boolean(groupCounts && !loadingStudents && directory.status === 'success');
  const groupReady = groupCheckComplete && !noMatchingStudents && groupCounts[criteria.mode] > 0;
  const retryStudents = () => setStudentAttempt(value => value + 1);
  const offerings = useDirectoryResource(loadTermOfferings, template?.courseAssignments?.length ? termId : null, attempt);
  const refresh = () => setAttempt(value => value + 1);
  const studentIssues = student => [
    ...compatibilityIssues(student, template, context),
    scheduleEligibilityIssue(student.termAssignment, criteria.mode, criteria.groupId),
  ].filter(Boolean);
  const canSelect = student => studentIssues(student).length === 0;
  const matches = eligibilityFilter
    ? rosterStudents.filter(student => canSelect(student) === (eligibilityFilter === 'ELIGIBLE'))
    : rosterStudents;
  const filteredPage = Math.min(criteria.page, Math.max(1, Math.ceil(matches.length / 10)));
  const students = eligibilityFilter ? matches.slice((filteredPage - 1) * 10, filteredPage * 10) : matches;
  const meta = eligibilityFilter && rosterMeta ? { page: filteredPage, total: matches.length } : rosterMeta;
  const visibleStudents = new Map(rosterStudents.map(student => [student.id, student]));
  const incompatible = selected.filter(student => studentIssues(visibleStudents.get(student.id) ?? student).length);
  const displayedStudents = [...students].sort((a, b) => {
    if (studentSort === 'name-asc') {
      return String(a.fullName ?? '').localeCompare(String(b.fullName ?? ''));
    }
    if (studentSort === 'name-desc') {
      return String(b.fullName ?? '').localeCompare(String(a.fullName ?? ''));
    }
    return String(a.studentNumber ?? '').localeCompare(String(b.studentNumber ?? ''), undefined, { numeric: true });
  });
  const switchMode = criteria.mode === 'assign' ? 'reassign' : 'assign';
  const canSwitchMode = template && students.some(student =>
    !compatibilityIssues(student, template, context).length &&
    (switchMode === 'reassign' ? student.termAssignment?.type === 'STANDARD' : student.termAssignment?.type === null));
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

  const canAdvanceToGroup = stage === 'edit' && activeStep === 0 && ready && hasEligibleStudents;
  const canAdvanceToStudents = stage === 'edit' && activeStep === 1 && ready && hasEligibleStudents && Boolean(template) && groupReady;
  const navigationType = useNavigationType();
  const academicScope = JSON.stringify([termId, criteria.major, criteria.semester, criteria.groupId, criteria.mode]);
  const previousScope = useRef(academicScope);
  const transitionScope = JSON.stringify([key, criteria.groupId, criteria.search, criteria.page, activeStep]);
  const pendingStatus = templates.status;
  const pendingError = templates.error;

  const releaseTransition = useCallback(request => {
    if (transition.current !== request) return false;
    transition.current = null;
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

  useEffect(() => {
    const changed = previousScope.current !== academicScope;
    previousScope.current = academicScope;
    if (navigationType !== 'POP' || !changed || ['processing', 'results'].includes(stage)) return;
    cancelTransition(transition.current);
    setSnapshot(null);
    setConfirmOpen(false);
    setAcknowledged(false);
    setError('');
    setFailedTransition(null);
    setReviewFailure(false);
    setEligibilityProblems([]);
    setStage('edit');
    setActiveStep(0);
    setAvailabilityAttempt(value => value + 1);
  }, [academicScope, navigationType, stage, cancelTransition]);

  useEffect(() => {
    const recovery = readAssignmentRecovery(locationState?.assignmentReturn);
    if (!recovery || contextKey(recovery) !== key || !['success', 'error'].includes(templates.status)) return;
    const shouldResume = !resumedRecovery.current && canAdvanceToGroup;
    const shouldVerify = !checkedReturnedTemplate.current && (shouldResume || resumedRecovery.current && activeStep === 1)
      && templates.status === 'success' && locationState.publishedTemplateId;
    if (!shouldResume && !shouldVerify) return;

    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      if (shouldResume) {
        resumedRecovery.current = true;
        setActiveStep(1);
      }
      if (!shouldVerify) return;
      checkedReturnedTemplate.current = true;
      const published = templates.value.find(item =>
        String(item._id ?? item.id) === locationState.publishedTemplateId
        && item.publicationStatus === 'PUBLISHED' && matchesAssignmentCohort(item, recovery));
      if (published) {
        const id = String(published._id ?? published.id);
        setReturnedTemplateId(id);
        setParams(current => {
          const next = new URLSearchParams(current);
          if (!next.get('groupId')) next.set('groupId', id);
          return next;
        }, { replace: true, state: locationState });
      }
    });
    return () => { cancelled = true; };
  }, [locationState, canAdvanceToGroup, key, templates, setParams, activeStep]);

  useEffect(() => () => cancelTransition(transition.current), [transitionScope, cancelTransition]);

  useEffect(() => {
    if (!pending || !['success', 'error'].includes(pendingStatus)) return;
    const messages = FORWARD_TRANSITIONS[pending.target];
    queueMicrotask(() => {
      if (!releaseTransition(pending)) return;
      if (pendingStatus === 'error') {
        toast.dismiss(pending.toastId);
        setFailedTransition(pending.target);
        setError(`${messages.error}. ${assignmentError(pendingError)}`);
        return;
      }
      if (!canAdvanceToGroup) {
        toast.dismiss(pending.toastId);
        return;
      }
      setStudentAttempt(value => value + 1);
      setActiveStep(pending.target);
      completionToast.current = showStepTransitionToast({
        id: pending.toastId, phase: 'complete', title: messages.ready,
      });
    });
  }, [pending, pendingStatus, pendingError, releaseTransition, canAdvanceToGroup]);

  function goBackTo(index) {
    if (busy.current || stage !== 'edit' || index >= activeStep) return;
    cancelTransition(transition.current);
    dismissCompletionToast();
    if (failedTransition) {
      setFailedTransition(null);
      setError('');
    }
    if (index === 1) retryStudents();
    setActiveStep(index);
  }

  function dismissCompletionToast() {
    if (completionToast.current === null) return;
    toast.dismiss(completionToast.current);
    completionToast.current = null;
  }

  function continueTo(target) {
    if (transition.current || busy.current) return;
    if (target === 3) {
      void validateSelection(false);
      return;
    }
    if (target === 1 ? !canAdvanceToGroup : target !== 2 || !canAdvanceToStudents) return;
    dismissCompletionToast();
    setError('');
    setFailedTransition(null);
    const messages = FORWARD_TRANSITIONS[target];
    const status = target === 1 ? templates.status : 'success';
    if (status === 'success') {
      if (target === 1) retryStudents();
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
    if (busy.current || stage !== 'edit') return;
    if (['termId', 'major', 'semester'].includes(field) && activeStep !== 0) return;
    if (field === 'groupId' && activeStep !== 1) return;
    cancelTransition(transition.current);
    setError('');
    setFailedTransition(null);
    setReviewFailure(false);
    if (['termId', 'major', 'semester', 'mode', 'groupId'].includes(field)) retryStudents();
    if (['termId', 'major', 'semester', 'mode'].includes(field)) setAvailabilityAttempt(value => value + 1);
    if (['termId', 'major', 'semester', 'mode', 'groupId'].includes(field)) setEligibilityProblems([]);
    if (field === 'mode' && value !== criteria.mode) {
      setSelection({ key: contextKey({ ...context, mode: value }), students: selected });
    }
    setParams(
      current => {
        const next = new URLSearchParams(current);
        next.set('termId', termId);
        if (value === '') next.delete(field);
        else next.set(field, String(value));
        if (field !== 'page') next.delete('page');
        if (['termId', 'major', 'semester'].includes(field)) next.delete('groupId');
        return next;
      },
      { replace: field === 'search' }
    );
  }

  function selectStudents(ids) {
    if (busy.current) return;
    if (ids.length > MAX_SELECTION) {
      setError('Select up to 100 students per operation. Your existing selection was kept.');
      return;
    }
    const known = new Map([...selected, ...students].map(student => [student.id, student]));
    setSelection({ key, students: ids.map(id => known.get(id)).filter(student => student && (selected.some(item => item.id === student.id) || canSelect(student))) });
    setError('');
    setEligibilityProblems(problems => problems.filter(problem => ids.includes(problem.id)));
  }

  async function validateSelection(openDetails) {
    const sourceStep = openDetails ? 3 : 2;
    if (stage !== 'edit' || activeStep !== sourceStep || busy.current || transition.current || reviewDisabled) return;
    dismissCompletionToast();
    const request = { controller: new AbortController() };
    transition.current = request;
    busy.current = true;
    setStage('checking');
    setError('');
    setReviewFailure(false);
    request.toastId = showStepTransitionToast({
      phase: 'loading',
      title: 'Checking selection',
      description: 'Checking the latest published group and student compatibility. No schedules are being changed.',
      onCancel: () => cancelTransition(request),
    });

    let operation;
    try {
      operation = freezeOperation(context, term, template, selected);
      operation = await preflightAssignment(
        operation,
        AbortSignal.any([request.controller.signal, AbortSignal.timeout(30000)])
      );
    } catch (failure) {
      if (releaseTransition(request)) {
        busy.current = false;
        toast.dismiss(request.toastId);
        setError(assignmentError(failure));
        setReviewFailure(true);
        setEligibilityProblems(failure.problems ?? []);
        setStage('edit');
        refresh();
      }
      return;
    }
    if (!releaseTransition(request)) return;
    busy.current = false;
    setEligibilityProblems([]);
    if (openDetails) {
      setSnapshot(operation);
      setAcknowledged(false);
      setStage('review');
    } else {
      setActiveStep(3);
      setStage('edit');
    }
    completionToast.current = showStepTransitionToast({
      id: request.toastId,
      phase: 'complete',
      title: openDetails ? 'Review is ready' : FORWARD_TRANSITIONS[3].ready,
      description: !openDetails ? undefined : operation.mode === 'reassign'
        ? 'No schedules will change until you confirm the reassignment.'
        : 'No schedules will change until you confirm the assignment.',
    });
  }

  async function confirm() {
    if (busy.current || !snapshot || !acknowledged || !confirmOpen || stage !== 'review' || activeStep !== 3
      || contextKey(snapshot) !== key || snapshot.templateId !== criteria.groupId) return;
    busy.current = true;
    dismissCompletionToast();
    setConfirmOpen(false);
    setStage('processing');
    setError('');
    setCheckingBeforeSend(true);
    setAnimateSuccess(false);
    let started = false;
    let savedReceipt = false;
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
      if (!receiptKey) throw new Error('An authenticated Coordinator account is required.');
      sessionStorage.setItem(receiptKey, JSON.stringify(initial));
      savedReceipt = true;
      setReceipt(initial);
      await preflightAssignment(snapshot, AbortSignal.timeout(30000), { verifyRevision: true });
      if (!mounted.current) return;
      started = true;
      setCheckingBeforeSend(false);
      const publish = results => {
        const current = JSON.parse(sessionStorage.getItem(receiptKey));
        if (current?.snapshot?.operationId !== snapshot.operationId) {
          throw new Error('The operation receipt changed. Processing stopped.');
        }
        const next = { snapshot, results, inProgress: true };
        sessionStorage.setItem(receiptKey, JSON.stringify(next));
        if (mounted.current) {
          setReceipt(next);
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
        setAnimateSuccess(!finalReceipt.receiptProblem && !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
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
          setReviewFailure(true);
          setEligibilityProblems(failure.problems ?? []);
          setError(savedReceipt
            ? `No assignment was sent. ${assignmentError(failure)}`
            : 'No assignment was sent. Enable session storage so the operation receipt can be saved, then recheck eligibility.');
          setAttempt(value => value + 1);
        }
      } else if (mounted.current) {
        setReceipt(readAssignmentReceipt(receiptKey));
        setStage('results');
        setError('The operation was interrupted. Verify any uncertain outcomes before attempting another assignment.');
      }
    } finally {
      busy.current = false;
    }
  }

  async function verifyCurrentGroups() {
    if (busy.current || !operation) return;
    busy.current = true;
    setCheckingOutcomes(true);
    setError('');
    try {
      const ids = results.filter(result => result.status === 'uncertain').map(result => result.student.id);
      setCurrentAssignments(await getStandardScheduleStatuses(operation.termId, ids, AbortSignal.timeout(30000)));
    } catch (failure) {
      setError(`Current term assignments could not be checked. ${assignmentError(failure)}`);
    } finally {
      busy.current = false;
      setCheckingOutcomes(false);
    }
  }

  function startAnother(recover = []) {
    if (busy.current || !operation) return;
    try {
      sessionStorage.removeItem(receiptKey);
    } catch {
      setError('The operation receipt could not be cleared. Enable session storage before starting another operation.');
      return;
    }
    setParams({
      mode: operation.mode, termId: operation.termId, major: operation.major,
      semester: operation.semester, groupId: operation.templateId,
    });
    setReceipt(null);
    setSnapshot(null);
    setCurrentAssignments(null);
    setSelection({ key: contextKey(operation), students: recover });
    setEligibilityProblems([]);
    setAcknowledged(false);
    setVerifiedUncertain(false);
    setStage('edit');
    setActiveStep(0);
    setAvailabilityAttempt(value => value + 1);
    setAttempt(value => value + 1);
    setError('');
    setReviewFailure(false);
  }

  function termAssignmentLabel(status) {
    if (!status) return 'Status unavailable';
    if (status.type === null) return 'No schedule';
    if (status.type !== 'STANDARD') return 'Non-standard schedule';
    return status.groupNumber == null ? 'Standard schedule · group unavailable' : `Group ${status.groupNumber}`;
  }

  const isAlreadyAssigned = student => !isReassign && student.termAssignment?.type === 'STANDARD' && !canSelect(student);
  const eligibleOnPage = students.filter(canSelect).length;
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
      label: 'Academic Standing',
      render: student => student.academicStanding?.replaceAll('_', ' ').toLowerCase()
        .replace(/\b\w/g, letter => letter.toUpperCase()) || '—',
    },
    {
      key: 'termStatus',
      label: 'Term Assignment',
      render: student => termAssignmentLabel(student.termAssignment),
    },
    {
      key: 'compatibility',
      label: 'Eligibility',
      render: student => {
        if (!template) return <span className="ga-muted">Choose a group to compare</span>;
        const issues = studentIssues(student);
        if (!issues.length) return <span className="ga-eligibility-badge is-eligible">Eligible</span>;
        const status = student.termAssignment;
        const standard = status?.type === 'STANDARD';
        const shortStatus = issues.length === 1 && standard
          ? isReassign
            ? status.templateId === criteria.groupId && 'Already in this group'
            : 'Already assigned'
          : issues.length === 1 && isReassign && status?.type === null && 'No standard schedule';
        return (
          <>
            <span className={`ga-eligibility-badge ${shortStatus === 'Already assigned' ? 'is-assigned' : shortStatus ? 'is-neutral' : 'is-blocked'}`} title={shortStatus ? issues[0] : undefined}>
              {shortStatus === 'Already assigned' && <CheckCircle2 size={13} aria-hidden="true" />}
              {shortStatus || 'Ineligible'}
            </span>
            <small className={shortStatus ? 'sr-only' : 'ga-eligibility-detail'}>{issues.join(' ')}</small>
          </>
        );
      },
    },
  ];

  const results = receipt?.results ?? [];
  const uncertainCount = results.filter(result => ['uncertain', 'sending'].includes(result.status)).length;
  const operation = receipt?.snapshot ?? snapshot;
  const completeSuccess = stage === 'results' && results.length > 0
    && results.length === operation?.students.length && results.every(result => result.status === 'success');
  const processedCount = results.filter(result => ['success', 'failed', 'uncertain'].includes(result.status)).length;
  const showingOutcomes = hash === '#ga-student-outcomes';
  useEffect(() => {
    if (stage !== 'results' || !['#ga-student-outcomes', '#ga-receipt-heading'].includes(hash)) return;
    const target = document.getElementById(hash === '#ga-student-outcomes' ? 'ga-student-outcomes' : 'ga-receipt-heading');
    target?.focus({ preventScroll: true });
    (document.getElementById('ga-outcomes-return') ?? target)?.scrollIntoView({ block: 'nearest' });
  }, [hash, stage]);
  const recoverable = results.filter(result => ['failed', 'not_attempted'].includes(result.status)).map(result => result.student);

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
    <main ref={attachAssignment} className="ga-page" data-winter-protect-controls="">
      <AdvisorPageHeader
        eyebrow=""
        title="Student Group Assignment"
        description="Select Normal Students, choose a published group, and review every schedule change before confirming."
      />

      {/* TOP STEPPER WORKFLOW COMPONENT */}
      <section className="scheduling-stepper" aria-label="Group assignment workflow">
        <div>
          <ol className="scheduling-stepper__list" aria-label="Scheduling steps">
            {GROUP_STEPS.map((step, index) => {
              const isActive = index === progressStep;
              const isCompleted = index < progressStep;

              return (
                <li key={step.id} className="scheduling-stepper__item">
                  <div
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
                  </div>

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
        </div>

        <div className="scheduling-stepper__current">
          <span className="scheduling-stepper__eyebrow">{currentStepEyebrow}</span>
          <h2>{currentStepTitle}</h2>
          <p>{currentStepDesc}</p>
        </div>
      </section>

      {error && (
        <div className="ga-feedback" role="alert">
          <strong>{reviewFailure ? 'Eligibility check could not be completed' : 'Please review this operation'}</strong>
          <p>{error}</p>
          {failedTransition && (
            <Button variant="outline" onClick={() => continueTo(failedTransition)}>
              {failedTransition === 1 ? 'Retry loading study groups' : 'Retry loading students'}
            </Button>
          )}
          {reviewFailure && (
            <div className="ga-footer-actions">
              {activeStep > 2 && <Button variant="outline" onClick={() => goBackTo(2)}>Back to selection</Button>}
              <Button variant="outline" onClick={() => goBackTo(1)}>Review published group</Button>
              <Button variant="outline" disabled={reviewDisabled || activeStep < 2} onClick={() => validateSelection(activeStep === 3)}>Recheck eligibility</Button>
            </div>
          )}
        </div>
      )}

      {stage === 'edit' && selection.key !== key && selection.students.length > 0 && (
        <p className="ga-feedback" role="status">Academic details updated. Your previous student selection was cleared.</p>
      )}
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

            <section className="ga-context" aria-label="Academic Details">
              <header>
                <h3>Academic Details</h3>
                <p>Changing the term, major, or semester clears your student selection.</p>
              </header>
              <div className="ga-context-fields">
                <div>
                  <label htmlFor="ga-term">Academic term</label>
                  <AcademicTermSelect
                    id="ga-term"
                    variant="field"
                    menuClassName="ga-winter-options"
                    terms={terms.terms}
                    invalid={fields.term || undefined}
                    value={termId}
                    disabled={terms.status !== 'success'}
                    placeholder={terms.status === 'loading' ? 'Loading terms…' : 'Select a term'}
                    onChange={value => update('termId', value)}
                  />
                </div>
                <div>
                  <label htmlFor="ga-faculty">Faculty</label>
                  <AssignmentSelect id="ga-faculty" label="Faculty" placeholder="Not available" disabled describedBy="ga-faculty-note" />
                  <small id="ga-faculty-note">Faculty filtering is unavailable.</small>
                </div>
                <div>
                  <label htmlFor="ga-major">Major</label>
                  <AssignmentSelect id="ga-major" label="Major" placeholder="Select a major" invalid={fields.major}
                    options={majors} value={criteria.major} disabled={options.status !== 'success'}
                    onChange={value => update('major', value)} />
                </div>
                <div>
                  <label htmlFor="ga-semester">Semester</label>
                  <AssignmentSelect id="ga-semester" label="Semester" placeholder="Select a semester" invalid={fields.semester}
                    options={semesters} value={criteria.semester} disabled={options.status !== 'success'}
                    onChange={value => update('semester', value)} />
                </div>
              </div>
              <StudentAvailability availability={availability} mode={criteria.mode}
                retry={() => setAvailabilityAttempt(value => value + 1)} changeMode={mode => update('mode', mode)} />
              {terms.status === 'success' && !terms.terms.length && (
                <Feedback title="No academic terms are available" onRetry={terms.retry}>An academic term must be configured before schedules can be assigned.</Feedback>
              )}
              {options.status === 'success' && (!majors.length || !semesters.length) && (
                <Feedback title="Major or semester choices are unavailable" onRetry={refresh}>Ask the student records administrator to check major and semester data.</Feedback>
              )}
              {terms.status === 'error' && <Feedback title="Academic terms could not be loaded" retryLabel="Retry loading terms" onRetry={terms.retry}>{terms.error}</Feedback>}
              {options.status === 'error' && <Feedback title="Major and semester choices could not be loaded" retryLabel="Retry loading majors and semesters" onRetry={refresh}>{assignmentError(options.error)}</Feedback>}
            </section>

            <div className="ga-step-footer">
              <span className="ga-step-footer__info">
                {ready ? `✓ Academic details selected: ${criteria.major} · Semester ${criteria.semester}` : contextGuidance}
              </span>
              <Button type="button" disabled={!canAdvanceToGroup || Boolean(pending)} onClick={() => continueTo(1)}>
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
                  <AssignmentSelect id="ga-group" label="Published study group" value={criteria.groupId}
                    onChange={value => update('groupId', value)} invalid={Boolean(criteria.groupId && !template && templates.status === 'success')}
                    disabled={!ready || !groups.length || templates.status !== 'success'}
                    placeholder={templates.status === 'loading' ? 'Loading published groups…' : 'Choose a published group'}
                    options={groups.map(item => ({
                      value: item._id ?? item.id,
                      label: `Group ${item.studyGroupNumber} · ${item.major} · Semester ${item.semester} · Published`,
                    }))} />
                  <small>{term ? `${term.academicYear} · ${term.season}` : 'Choose an academic term first.'}</small>
                </div>
              </div>
              {templates.status === 'error' && <Feedback title="Groups could not be loaded" retryLabel="Retry loading study groups" onRetry={refresh}>{assignmentError(templates.error)}</Feedback>}
              {publishedOnReturn && !groupReady && (
                <div className="ga-template-published" role="status">
                  <CheckCircle2 aria-hidden="true" size={20} />
                  <div><strong>Schedule template successfully published</strong>
                    <p>Group {template.studyGroupNumber} matches your selected term, major, and semester.</p>
                  </div>
                </div>
              )}
              {activeStep === 1 && template && (
                groupCheckFailed ? (
                  <div className="ga-feedback" role="alert">
                    <strong>Unable to load eligible students</strong>
                    <p>{publishedOnReturn
                      ? "Your schedule template has been saved and published. However, we couldn't load the students for this group."
                      : "We couldn't load the students for this published group."}</p>
                    {publishedOnReturn && <p>You do not need to create another template. Retry loading students to continue.</p>}
                    <Button type="button" className="ga-template-toggle" onClick={retryStudents}>
                      <RefreshCw size={16} aria-hidden="true" /> Retry loading students
                    </Button>
                  </div>
                ) : !groupCheckComplete ? (
                  <div className="ga-availability-loading" role="status" aria-busy="true" aria-label={`Checking eligible students for Group ${template.studyGroupNumber}`}><SkeletonText lines={2} /></div>
                ) : groupReady ? (
                  <div className="ga-template-published" role="status">
                    <CheckCircle2 aria-hidden="true" size={20} />
                    <div><strong>Your study group is ready!</strong>
                      <p>Group {template.studyGroupNumber}{publishedOnReturn ? ' has been successfully published and eligible students are available.' : ' is published and eligible students are available.'}</p>
                    </div>
                  </div>
                ) : (
                  <div className="ga-feedback" role="status">
                    <strong>{noMatchingStudents ? 'No matching Normal Students' : 'No eligible students for this group'}</strong>
                    <p>{noMatchingStudents
                      ? 'There are no Normal Students matching your selected academic details.'
                      : isReassign && groupCounts.sameGroup
                        ? 'Matching students with a standard schedule are already in this study group.'
                        : isReassign
                          ? 'Matching students do not have a standard schedule for this term.'
                          : 'Matching students already have schedules for this term.'}</p>
                    <div className="ga-footer-actions">
                      {!noMatchingStudents && isReassign && groupCounts.sameGroup > 0 && hasEligibleStudents && (
                        <TemplateRecovery
                          key={groupKey}
                          replacementFor={criteria.groupId}
                          cohort={{ mode: criteria.mode, termId, major: criteria.major, semester: criteria.semester,
                            termLabel: `${term.academicYear} · ${term.season}` }}
                          drafts={compatibleTemplateDrafts(templates.value, context)}
                          onAvailabilityChanged={retryStudents}
                        />
                      )}
                      <Button type="button" variant="outline" onClick={() => goBackTo(0)}>Change academic details</Button>
                      <Button type="button" variant="outline" onClick={retryStudents}>Check again</Button>
                    </div>
                  </div>
                )
              )}
              {activeStep === 1 && ready && hasEligibleStudents && templates.status === 'success' && !groups.length && (
                <TemplateRecovery
                  key={key}
                  cohort={{ mode: criteria.mode, termId, major: criteria.major, semester: criteria.semester,
                    termLabel: `${term.academicYear} · ${term.season}` }}
                  drafts={compatibleTemplateDrafts(templates.value, context)}
                  onChangeContext={() => goBackTo(0)}
                  onAvailabilityChanged={() => { goBackTo(0); setAvailabilityAttempt(value => value + 1); }}
                />
              )}
              {criteria.groupId && !template && templates.status === 'success' && (
                <p role="alert">The chosen group is unavailable in this context. Choose another published group.</p>
              )}
              {!criteria.groupId && !template && templates.status === 'success' && groups.length > 0 && (
                <div className="ga-group-empty">
                  <span><CalendarDays size={30} aria-hidden="true" /></span>
                  <h3>No study group selected yet</h3>
                  <p>Select a published study group above to preview its curriculum, scheduled slots and current occupancy.</p>
                </div>
              )}
              {template && <CurriculumPreview key={criteria.groupId} template={template} offerings={offerings} onRetry={refresh} />}
            </section>

            <div className="ga-step-footer">
              <Button variant="outline" type="button" onClick={() => goBackTo(0)}>
                ← Back to Academic Details
              </Button>
              <div className="ga-footer-actions">
                <span className="ga-step-footer__info">
                  {template ? `✓ Selected: Group ${template.studyGroupNumber}` : 'Choose a published group template to continue.'}
                </span>
                <Button type="button" disabled={!canAdvanceToStudents || Boolean(pending)} onClick={() => continueTo(2)}>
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
                <strong>{isReassign ? 'Reassignment eligibility' : 'Assignment eligibility'}</strong>
                <p>{isReassign ? 'Select students with a standard schedule in a different group.' : 'Select students without a schedule for this term.'} Slot availability is checked when each assignment is processed.</p>
                {canSwitchMode && (
                  <Button type="button" variant="outline" onClick={() => update('mode', switchMode)}>
                    {isReassign ? 'Switch to Assign Schedule' : 'Switch to Reassign Schedule'}
                  </Button>
                )}
              </div>
            </div>

            {eligibilityProblems.length > 0 && (
              <div className="ga-selection-notice" role="status">
                <ul>{eligibilityProblems.map(problem => <li key={problem.id}>{problem.message}</li>)}</ul>
                <Button type="button" variant="outline" onClick={() => {
                  selectStudents(selected.filter(student => !eligibilityProblems.some(problem => problem.id === student.id)).map(student => student.id));
                }}>Remove flagged students</Button>
              </div>
            )}
            <section ref={studentSection} className="ga-students" aria-label="Find and select students">
              <header>
                <div>
                  <h3>Normal Students</h3>
                </div>
                {meta && (
                  <ul className="ga-student-counts" aria-label="Student selection counts">
                    <li>{meta.total} matching students</li>
                    <li>{eligibleOnPage} eligible on this page</li>
                    <li>{selected.length} selected</li>
                  </ul>
                )}
              </header>

              <div className="ga-search-row guc-directory-toolbar flex-wrap">
                <div className="min-w-[240px] flex-1">
                  <DirectorySearch
                    id="ga-directory"
                    state={{ searchInput: criteria.search, criteria: studentFilters }}
                    dispatch={action => {
                      if (action.type === 'searchEdited') update('search', action.value);
                    }}
                  />
                </div>
                <DirectoryFilters
                  id="ga-directory"
                  state={{ criteria: studentFilters }}
                  dispatch={action => {
                    if (action.type === 'filtersApplied') {
                      setStudentFilters(cur => ({ ...cur, ...action.filters }));
                      update('page', '');
                    }
                    if (action.type === 'criteriaCleared') {
                      setStudentFilters({ academicStanding: '', eligibility: '' });
                      update('page', '');
                    }
                  }}
                  fields={STUDENT_FILTER_FIELDS}
                  options={STUDENT_FILTER_OPTIONS}
                />
                <DirectorySort
                  value={studentSort}
                  options={STUDENT_SORT_OPTIONS}
                  onChange={setStudentSort}
                />
                {(criteria.search || studentFilters.academicStanding || studentFilters.eligibility) && students.length > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      update('search', '');
                      setStudentFilters({ academicStanding: '', eligibility: '' });
                    }}
                  >
                    Clear search
                  </Button>
                )}
              </div>

              <p className="ga-active-filters">
                {term ? `${term.academicYear} · ${term.season}` : 'No term selected'} · {criteria.major || 'Choose major'} · {criteria.semester ? `Semester ${criteria.semester}` : 'Choose semester'}
              </p>

              {!ready ? (
                <div className="ga-start-state">
                  <UsersRound size={28} aria-hidden="true" />
                  <h3>Choose academic details to find students</h3>
                  <p>Select a term, major, and semester to find matching students.</p>
                  <Button variant="outline" type="button" onClick={() => goBackTo(0)}>Change academic details</Button>
                </div>
              ) : loadingStudents ? (
                <DirectoryResultsSkeleton columns={columns.map(column => column.label)} loadingLabel="Loading Normal Students" />
              ) : directory.status === 'error' ? (
                <Feedback title="Students could not be loaded" retryLabel="Retry loading students" onRetry={retryStudents}>
                  {assignmentError(directory.error)}
                </Feedback>
              ) : !students.length && filtersApplied ? (
                <p className="ga-table-help" role="status">No students match the selected filters.</p>
              ) : !students.length ? (
                <div className="ga-start-state" role="status">
                  <h3>No matching Normal Students</h3>
                  <p>{criteria.search ? 'Try another name, ID or email.' : 'No Normal Students match this major and semester.'}</p>
                  <Button variant="outline" type="button" onClick={() => criteria.search ? update('search', '') : goBackTo(0)}>
                    {criteria.search ? 'Clear search' : 'Change academic details'}
                  </Button>
                </div>
              ) : (
                <>
                  {incompatible.length > 0 && !eligibilityProblems.length && (
                    <div className="ga-selection-notice" role="status">
                      <p>Some selected students are no longer eligible for this study group.</p>
                      <Button variant="outline" type="button" onClick={() => {
                        const blocked = new Set(incompatible.map(student => student.id));
                        selectStudents(selected.filter(student => !blocked.has(student.id)).map(student => student.id));
                      }}>Remove ineligible selections</Button>
                    </div>
                  )}
                  {!eligibleOnPage && (
                    <div className="ga-selection-notice" role="status">
                      <p>None of the students on this page can be assigned to this study group.</p>
                      <ul>{[...new Set(students.flatMap(studentIssues))].map(issue => <li key={issue}>{issue}</li>)}</ul>
                      <div className="ga-footer-actions">
                        <Button variant="outline" type="button" onClick={() => goBackTo(1)}>Choose another study group</Button>
                        <Button variant="outline" type="button" onClick={() => goBackTo(0)}>Change academic details</Button>
                      </div>
                    </div>
                  )}
                  <p className="ga-table-help">Select All applies to eligible students on this page only. On smaller screens, scroll sideways for more columns.</p>
                  {!isReassign && <p className="ga-table-help">Students already assigned for this term cannot be selected for a new assignment.</p>}
                  <StudentTable
                    columns={columns}
                    getRowClassName={student => !canSelect(student) ? (isAlreadyAssigned(student) ? 'ga-ineligible-row ga-already-assigned' : 'ga-ineligible-row') : undefined}
                    selectionIndicator={student => isAlreadyAssigned(student) && (
                      <span className="ga-assigned-indicator" role="img" aria-label="Existing assignment"><Check size={13} aria-hidden="true" /></span>
                    )}
                    rows={displayedStudents}
                    selectable
                    isRowSelectable={canSelect}
                    disableIneligibleSelection
                    selectedIds={selected.map(student => student.id)}
                    onSelectionChange={selectStudents}
                    scrollLabel="Normal Student selection table"
                  />
                  <AdvisorDirectoryPagination
                    page={meta?.page ?? criteria.page}
                    pageSize={10}
                    total={meta?.total ?? 0}
                    onPageChange={value => update('page', value)}
                  />
                </>
              )}
            </section>

            <div className="ga-step-footer">
              <Button variant="outline" type="button" onClick={() => goBackTo(1)}>
                ← Back to Study Group
              </Button>
              <div className="ga-footer-actions">
                <span className="ga-step-footer__info">
                  {selected.length > 0 ? `✓ ${selected.length} student${selected.length > 1 ? 's' : ''} selected` : 'Select at least one Normal Student to continue.'}
                </span>
                <Button type="button" disabled={reviewDisabled} onClick={() => continueTo(3)}>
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
                  <strong ref={selectionHeading} tabIndex={-1} aria-live="polite">{selected.length} {selected.length === 1 ? 'student' : 'students'} selected</strong>
                  <p>{hiddenCount ? `${hiddenCount} selected outside this page or search.` : 'Selections stay with you across pages and searches.'}</p>
                </div>
                <SelectionConfirmation
                  trigger={<Button variant="ghost" size="sm" disabled={!selected.length}>Clear Selection</Button>}
                  title="Clear selected students?"
                  description={`Are you sure you want to remove all ${selected.length} selected ${selected.length === 1 ? 'student' : 'students'} from your current selection?`}
                  cancelLabel="Keep selection" actionLabel="Clear selection"
                  portalContainer={selectionPortal} finalFocus={() => selectionHeading.current}
                  onConfirm={() => setSelection({ key, students: [] })}
                />
              </div>

              {selected.length > 0 && (
                <details className="ga-selected-list">
                  <summary ref={selectionDetails}>Review selected identities · {selected.length} {selected.length === 1 ? 'student' : 'students'}</summary>
                  <div className="ga-review-list ga-selected-table" role="region" aria-label="Selected students" tabIndex={0}>
                    <table>
                      <thead><tr><th scope="col">Student ID</th><th scope="col">Normal Student</th><th scope="col">Action</th></tr></thead>
                      <tbody>
                        {selected.map(student => (
                          <tr key={student.id}>
                            <td>{student.studentNumber}</td>
                            <td>{student.fullName}</td>
                            <td><SelectionConfirmation
                              trigger={<Button variant="outline" size="sm" aria-label={`Remove ${student.fullName} from selection`}>Remove</Button>}
                              title="Remove this student?"
                              description={`Are you sure you want to remove ${student.fullName} from your current selection?`}
                              cancelLabel="Keep student" actionLabel="Remove student"
                              portalContainer={selectionPortal} finalFocus={() => selectionDetails.current ?? selectionHeading.current}
                              onConfirm={() => selectStudents(selected.filter(item => item.id !== student.id).map(item => item.id))}
                            /></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              )}

              {template && incompatible.length > 0 && (
                <div role="alert" className="ga-selection-notice">
                  <p>{incompatible.length} selected students are ineligible for this operation.</p>
                  <ul>{incompatible.map(student => (
                    <li key={student.id}>{student.studentNumber}: {studentIssues(visibleStudents.get(student.id) ?? student).join(' ')}</li>
                  ))}</ul>
                  <Button type="button" variant="outline" onClick={() => selectStudents(selected.filter(student => !incompatible.includes(student)).map(student => student.id))}>
                    Remove ineligible students
                  </Button>
                </div>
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
                  <dt>Major and semester</dt>
                  <dd>{criteria.major || '—'} · Semester {criteria.semester || '—'}</dd>
                </div>
                <div>
                  <dt>Selected students</dt>
                  <dd>{selected.length}</dd>
                </div>
              </dl>
            </section>

            <div className="ga-step-footer ga-step-footer--review">
              <Button variant="outline" type="button" onClick={() => goBackTo(2)}>
                ← Back to Select Students
              </Button>
              <Button
                ref={reviewButton}
                disabled={Boolean(reviewDisabled)}
                onClick={() => validateSelection(true)}
                aria-describedby={disabledReason ? 'ga-review-guidance' : undefined}
              >
                {stage === 'checking' ? 'Checking selection…' : isReassign ? 'Review Reassignment' : 'Review Assignment'}
              </Button>
            </div>
            {disabledReason && <span className="ga-step-footer__info" id="ga-review-guidance">{disabledReason}</span>}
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
                : 'Processed schedules will be created from the selected group’s published template.'}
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
            <CurriculumPreview key={criteria.groupId} template={template} offerings={offerings} onRetry={refresh} />
          )}

          <p className="ga-policy-note">
            Student eligibility and the published group were checked. Slot availability is checked during submission.
          </p>

          <p className="ga-table-help">Scroll horizontally to review every student detail on smaller screens.</p>

          <div className="ga-review-list" role="region" tabIndex={0} aria-label="All selected student identities">
            <table>
              <thead>
                <tr>
                  <th>Student ID</th>
                  <th>Student</th>
                  <th>Current group</th>
                  <th>Destination group</th>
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
                    <td>{student.termAssignment?.groupNumber != null ? `Group ${student.termAssignment.groupNumber}` : snapshot.mode === 'assign' ? 'No schedule' : 'Group unavailable'}</td>
                    <td>Group {snapshot.groupNumber}</td>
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
                : `I have verified that these students do not already have a standard schedule for ${snapshot.termLabel}. `}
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
                      : 'Students with an existing schedule will be skipped.'}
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
          <header className={completeSuccess ? 'ga-complete-heading' : undefined}>
            {completeSuccess && (
              <svg className={`ga-success-mark${animateSuccess ? ' is-animated' : ''}`} viewBox="0 0 112 112" fill="none" aria-hidden="true">
                <circle cx="56" cy="56" r="49" pathLength="1" />
                <path d="m33 56 15 15 30-31" pathLength="1" onAnimationEnd={() => setAnimateSuccess(false)} />
              </svg>
            )}
            <span className="ga-kicker">
              Operation receipt · {operation.mode === 'reassign' ? 'Reassignment' : 'Assignment'}
            </span>
            <h2 tabIndex={-1} ref={heading} id="ga-receipt-heading">
              {stage === 'processing'
                ? <><LoaderCircle className="ga-processing-spinner" aria-hidden="true" />{operation.mode === 'reassign' ? 'Reassigning student schedules...' : 'Assigning student schedules...'}</>
                : completeSuccess ? (operation.mode === 'reassign' ? 'Reassignment successful!' : 'Assignment successful!') : 'Assignment results'}
            </h2>
            {completeSuccess && <p className="ga-success-description">
              {results.length} {results.length === 1 ? 'student has' : 'students have'} been successfully {operation.mode === 'reassign' ? 'reassigned' : 'assigned'} to Study Group {operation.groupNumber}.
            </p>}
            <p>
              {operation.termLabel} · {operation.major} · Semester {operation.semester}{!completeSuccess && ` · Group ${operation.groupNumber}`}
            </p>
          </header>

          {stage === 'processing' && (
            <div className="ga-progress" role="status" aria-live="polite">
              <strong>{processedCount} of {operation.students.length} students processed</strong>
              {checkingBeforeSend && <p>Rechecking students and the published group…</p>}
              <p>Leave this page open until processing completes. Leaving stops remaining requests. A request already sent may still complete.</p>
            </div>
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

          {stage === 'results' && <p className="ga-muted">{processedCount} of {operation.students.length} students processed</p>}

          <p className="ga-table-help">Scroll horizontally to read every outcome and next step on smaller screens.</p>

          {showingOutcomes && <div id="ga-outcomes-return">
            <Button variant="outline" nativeButton={false} render={<Link to={{ pathname, search: locationSearch, hash: '#ga-receipt-heading' }} />}>
              <ArrowLeft aria-hidden="true" /> Back to Assignment Results
            </Button>
          </div>}
          <div className="ga-review-list ga-outcomes" role="region" tabIndex={0} id="ga-student-outcomes" aria-label="Individual student outcomes">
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
                          {currentAssignments
                            ? `Current term assignment: ${termAssignmentLabel(currentAssignments.get(result.student.id))}. The outcome of the interrupted request is still unconfirmed.`
                            : 'Check the current term assignment before attempting another operation for this student.'}
                        </small>
                      )}
                    </td>
                    <td>
                      {stage === 'results' && (
                        <Button size="sm" variant="outline" nativeButton={false} render={<Link
                          to={`/coordinator/students/${encodeURIComponent(result.student.id)}`}
                          state={{ assignmentReceiptId: operation.operationId, assignmentReceiptReturn: pathname + locationSearch }}
                        />}>View Profile</Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {stage === 'results' && (
            <div className="ga-next-actions">
              {uncertainCount > 0 && (
                <Button variant="outline" disabled={checkingOutcomes} onClick={verifyCurrentGroups}>
                  {checkingOutcomes ? 'Checking current groups…' : 'Check current term groups'}
                </Button>
              )}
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
              {recoverable.length > 0 && uncertainCount === 0 && (
                <Button variant="outline" onClick={() => startAnother(recoverable)}>Review unsuccessful students</Button>
              )}
              <div className="ga-receipt-actions">
                <Button className="ga-receipt-primary" disabled={checkingOutcomes || (uncertainCount > 0 && !verifiedUncertain)} onClick={() => startAnother()}>
                  <UserPlus aria-hidden="true" />
                  {operation.mode === 'reassign' ? 'Reassign more students' : 'Assign more students'}
                </Button>
              </div>
            </div>
          )}
        </section>
      )}
    </main>
  );
}
