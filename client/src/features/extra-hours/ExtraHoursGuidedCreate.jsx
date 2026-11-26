import { CalendarPlus, ArrowRight } from 'lucide-react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { assignBachelorProject } from '../../api/bachelorProjects.js';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogTitle, DialogDescription, DialogTrigger } from '../../components/ui/dialog.jsx';
import { Button } from '../../components/ui/button.jsx';
import { listAdvisingStudents, getAdvisingStudent } from '../../api/advisingStudents.js';
import { getExtraHoursContext, getExtraHoursTerms } from '../../api/extraHours.js';
import { useExtraHoursResource } from './useExtraHoursResource.js';
import { RequestForm } from './ExtraHoursCreate.jsx';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../components/ui/table.jsx';
import { RequestBadge } from './ExtraHoursUI.jsx';
import { fieldClass, money } from './presentation.js';
import { ExtraHoursStepSkeleton } from './ExtraHoursStepSkeleton.jsx';

function Feedback({ resource, step = 2, variant = "content" }) {
  return resource.loading ? <ExtraHoursStepSkeleton step={step} variant={variant} /> : resource.error ? <div role="alert"><p>{resource.error}</p><Button variant="outline" onClick={resource.retry}>Try again</Button></div> : null;
}

function Details({ student, termId, step, onStep, onCancel, onBusy, actionsContainer, preselectedCourseIds = [], fromBachelorProject = false }) {
  const navigate = useNavigate();
  const loader = useCallback(signal => getExtraHoursContext(student.id, termId, { signal }), [student.id, termId]);
  const resource = useExtraHoursResource(loader);
  if (resource.errorCode === 'ADVISING_DRAFT_REQUIRED') {
    return <section className="mai-eh-draft-required" role="status">
      <div className="mai-eh-draft-icon"><CalendarPlus aria-hidden="true" /></div>
      <h3>Advising draft required</h3>
      <p>Create an advising draft for the selected semester before requesting extra credit hours for this student.</p>
      <Button type="button" onClick={() => {
        onCancel();
        navigate(`/advisor/students/${encodeURIComponent(student.id)}/scheduling-review?termId=${encodeURIComponent(termId)}`);
      }}>Create advising draft <ArrowRight aria-hidden="true" size={16} /></Button>
      <small>Or select a different semester above.</small>
    </section>;
  }
  return <><Feedback resource={resource} step={step} />{resource.data && <RequestForm context={resource.data.data} guided step={step} onStep={onStep} onCancel={onCancel} onBusy={onBusy} actionsContainer={actionsContainer} preselectedCourseIds={preselectedCourseIds} fromBachelorProject={fromBachelorProject} />}</>;
}

function BachelorDetails({ courses, studentId, termId, step, onStep, onCancel, onBusy, actionsContainer, onSubmitted }) {
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [selectedIds, setSelectedIds] = useState(() => courses.map(course => course.offeringId));
  const selected = courses.filter(course => selectedIds.includes(course.offeringId));
  const estimatedTotal = selected.every(course => course.pricePerHourPiasters != null)
    ? selected.reduce((cost, course) => cost + course.creditHours * course.pricePerHourPiasters, 0)
    : null;
  const total = selected.reduce((hours, course) => hours + course.creditHours, 0);

  async function submit() {
    setError('');
    setSubmitting(true);
    onBusy(true);
    let result;
    try {
      result = await assignBachelorProject(studentId, {
        termId,
        additionalCourseOfferingIds: selected.map(course => course.offeringId),
        requestOptionalCourses: true,
      });
    } catch (error) {
      setError(error.response?.data?.error?.message ??
        'Could not confirm submission. Check Extra-hours requests before trying again.');
    } finally {
      setSubmitting(false);
      onBusy(false);
    }
    if (!result) return;
    toast.success('Extra-hours request submitted.');
    if (onSubmitted) onSubmitted();
    else navigate(`/advisor/extra-hours/${result.data.extraHoursRequestId}`, { replace: true });
  }

  return <>
    <section className="mai-eh-layout">
      <h2>{step === 2 ? 'Select courses & extra hours' : 'Selected courses & extra hours'}</h2>
      <p className="text-sm text-muted-foreground">
        {step === 2
          ? 'Your optional courses are preselected. Each selected course is requested for its full credit hours.'
          : 'Selected courses and requested extra hours are subject to Coordinator approval and payment.'}
      </p>
      <div className="eh-table-wrap eh-course-selection">
        <Table aria-label="Bachelor Project optional courses">
          <TableHeader><TableRow><TableHead>Course</TableHead><TableHead>Extra hours</TableHead><TableHead>Subtotal</TableHead></TableRow></TableHeader>
          <TableBody>
            {(step === 2 ? courses : selected).map(course => {
              const checked = selectedIds.includes(course.offeringId);
              return <TableRow key={course.offeringId} data-selected={checked}>
                <TableCell>
                  <label className="eh-course-option">
                    <input type="checkbox" checked={checked} disabled={step === 3 || submitting}
                      onChange={event => {
                        const include = event.target.checked;
                        setSelectedIds(ids => include
                          ? [...ids, course.offeringId]
                          : ids.filter(id => id !== course.offeringId));
                        setError('');
                      }} />
                    <span className="eh-course-information">
                      <span className="eh-course-name">{course.name}</span><span className="mai-eh-meta"><span>{course.courseCode}</span><span>·</span><span>{course.creditHours} CH</span><span>·</span><span>{course.courseCategory ? <RequestBadge value={course.courseCategory} /> : '—'}</span></span><span className="mai-eh-rate">{money(course.pricePerHourPiasters)} / hour</span>
                    </span>
                  </label></TableCell>
                <TableCell><input className={`${fieldClass} eh-hours-input`} type="number"
                  aria-label={`Requested extra hours for ${course.courseCode}`}
                  value={course.creditHours} readOnly disabled={!checked} /></TableCell>
                <TableCell>{money(checked && course.pricePerHourPiasters != null
                  ? course.creditHours * course.pricePerHourPiasters : null)}</TableCell>
              </TableRow>;
            })}
          </TableBody>
        </Table>
      </div>
      <div className="eh-cost-summary" aria-live="polite" aria-label="Estimated request cost">
        <div className="eh-summary-selection">
          <span>Selected courses</span>
          <strong>{selected.length} courses · {total} extra hours</strong>
        </div>
        <div className="eh-summary-total">
          <span>Estimated total</span>
          <strong>{money(estimatedTotal)}</strong>
        </div>
      </div>
    </section>
    {error && <p className="text-destructive" role="alert">{error}</p>}
    {actionsContainer && createPortal(
      <div className="eh-guided-actions">
        {step === 3 && <Button variant="outline" disabled={submitting} onClick={() => onStep(2)}>Back</Button>}
        <Button variant="ghost" disabled={submitting} onClick={onCancel}>Cancel</Button>
        {step === 2
          ? <Button disabled={!selected.length} onClick={() => onStep(3)}>Review request</Button>
          : <Button disabled={submitting} onClick={submit}>{submitting ? 'Submitting…' : 'Submit request'}</Button>}
      </div>,
      actionsContainer,
    )}
  </>;
}

function Journey({ onCancel, onBusy, initialStudentId = '', initialTermId = '', bachelorCourses, onBachelorSubmitted, preselectedCourseIds = [] }) {
  const prefilled = Boolean(initialStudentId && initialTermId);
  const [step, setStep] = useState(prefilled ? 2 : 1);
  const [actionsContainer, setActionsContainer] = useState(null);
  const [busy, setBusy] = useState(false);
  const reportBusy = useCallback(value => { setBusy(value); onBusy(value); }, [onBusy]);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [student, setStudent] = useState(null);
  const [termId, setTermId] = useState(prefilled ? String(initialTermId) : '');
  const [prefillError, setPrefillError] = useState('');
  useEffect(() => {
    if (!prefilled) return;
    const controller = new AbortController();
    getAdvisingStudent(initialStudentId, { signal: controller.signal })
      .then(response => {
        if (controller.signal.aborted) return;
        const value = response.data;
        if (!value) throw new Error('Student not found.');
        setStudent({ ...value, id: String(value.id ?? value._id ?? initialStudentId) });
      })
      .catch(error => {
        if (!controller.signal.aborted) setPrefillError(error.response?.data?.error?.message ?? error.message ?? 'Unable to load selected student.');
      });
    return () => controller.abort();
  }, [prefilled, initialStudentId]);
  const heading = useRef(null);
  useEffect(() => { heading.current?.focus(); }, [step]);
  useEffect(() => { const timer = setTimeout(() => { setQuery(search.trim()); setPage(1); }, 300); return () => clearTimeout(timer); }, [search]);
  const studentLoader = useCallback(signal => listAdvisingStudents({ scope: 'mine', search: query, page, pageSize: 5, sort: 'student-number' }, { signal }), [query, page]);
  const students = useExtraHoursResource(studentLoader);
  const termLoader = useCallback(signal => getExtraHoursTerms({ signal }), []);
  const terms = useExtraHoursResource(termLoader);
  const bachelorTermAvailable = Boolean(
    bachelorCourses && terms.data?.data.some(term => String(term._id ?? term.id) === termId)
  );
  const bachelorReady = Boolean(student && bachelorTermAvailable);
  return <>
    <ol className="eh-guided-progress" aria-label="Request progress">{['Student', 'Request details', 'Review'].map((label, index) => <li key={label} data-complete={step > index + 1} aria-current={step === index + 1 ? 'step' : undefined}><span>{step > index + 1 ? '✓' : index + 1}</span>{label}</li>)}</ol>
    <div className="eh-guided-body" key="body">
      <h2 ref={heading} tabIndex={-1}>{step === 1 ? 'Select advising student' : step === 2 ? 'Request details' : 'Review and submit'}</h2>
      {prefillError && <p role="alert">{prefillError}</p>}
      <div hidden={step !== 1}>
        <p className="text-sm text-muted-foreground">Choose one of your assigned advising students. Eligibility and available courses are checked for the selected semester in the next step.</p>
        <label className="eh-guided-field">Search by name or student ID<input className={fieldClass} type="search" placeholder="Name or student ID…" value={search} onChange={event => setSearch(event.target.value)} /></label>
        {student && <p className="eh-selected-student">Selected: <strong>{student.fullName}</strong> · {student.studentNumber}</p>}
        <Feedback resource={students} step={1} />
        {students.data && <><fieldset className="eh-student-options"><legend className="sr-only">Assigned advising students</legend>{students.data.data.map(item => <label key={item.id}><input type="radio" name="extra-hours-student" disabled={item.advisingReason === 'probation'} data-selected={student?.id === item.id} checked={student?.id === item.id} onChange={() => { setStudent(item); setTermId(''); }} /><span><strong>{item.fullName}</strong><small>Student ID: {item.studentNumber}{item.advisingReason === 'probation' ? ' · Ineligible: probation students cannot receive extra hours.' : ''}</small></span></label>)}</fieldset>
          {!students.data.data.length && <p role="status">{query ? 'No assigned advising students match this search. Try a name or student ID.' : 'No assigned advising students are available. Only the assigned Advisor can create a request; contact the Coordinator to check assignments.'}</p>}
          <div className="eh-guided-pagination"><Button variant="outline" disabled={page <= 1 || students.loading} onClick={() => setPage(value => value - 1)}>Previous results</Button><span>Page {page}</span><Button variant="outline" disabled={page >= (students.data.meta?.totalPages ?? 1)} onClick={() => setPage(value => value + 1)}>More results</Button></div></>}

      </div>
      {prefilled && !student && !prefillError && <ExtraHoursStepSkeleton step={step} variant="full" />}
      {student && <div hidden={step === 1}>
        <div className="mai-eh-identity" hidden={step === 3 && !bachelorCourses}>
        <p hidden={step === 3 && !bachelorCourses} className="eh-selected-student"><strong>{student.fullName}</strong> · Student ID: {student.studentNumber}</p>
        <div hidden={step === 3 && !bachelorCourses}><Feedback resource={terms} variant="term" />{terms.data && <label className="eh-guided-field">Semester<select disabled={busy || Boolean(bachelorCourses)} className={fieldClass} value={termId} onChange={event => setTermId(event.target.value)}><option value="">Choose a term</option>{terms.data.data.map(term => <option key={term._id ?? term.id} value={term._id ?? term.id}>{term.academicYear} {term.season}</option>)}</select></label>}{terms.data && !terms.data.data.length && <p>No academic terms are available. Ask the Administrator to configure a term.</p>}</div>
        </div>
        {bachelorCourses && terms.loading && <ExtraHoursStepSkeleton step={step} />}
        {bachelorReady &&
          <BachelorDetails onSubmitted={onBachelorSubmitted} courses={bachelorCourses} studentId={student.id} termId={termId} step={step} onStep={setStep} onCancel={onCancel} onBusy={reportBusy} actionsContainer={actionsContainer} />}
        {bachelorCourses && terms.data && !bachelorTermAvailable &&
          <p role="alert">This semester is unavailable. Close the panel and choose an available semester in scheduling.</p>}
        {!bachelorCourses && termId && <Details key={`${student.id}:${termId}`} student={student} termId={termId} step={step} onStep={setStep} onCancel={onCancel} onBusy={reportBusy} actionsContainer={actionsContainer} preselectedCourseIds={prefilled ? preselectedCourseIds : []} fromBachelorProject={prefilled} />}

      </div>}
    </div>
    <footer className="eh-guided-footer" ref={setActionsContainer}>
      {(!bachelorReady || !actionsContainer) && <div className="eh-guided-fallback eh-guided-actions">
        {step > 1 && !bachelorCourses && <Button variant="outline" disabled={busy} onClick={() => setStep(step - 1)}>Back</Button>}
        <Button variant="ghost" disabled={busy} onClick={onCancel}>Cancel</Button>
        {!bachelorCourses && <Button disabled={step !== 1 || !student} onClick={() => setStep(2)}>Next</Button>}
      </div>}
    </footer>
  </>;
}

export function ExtraHoursGuidedCreate({ open: controlledOpen, onOpenChange, initialStudentId = '', initialTermId = '', bachelorCourses, onBachelorSubmitted, preselectedCourseIds = [], showTrigger = false }) {
  const [internalOpen, setInternalOpen] = useState(false);
  const controlled = controlledOpen !== undefined;
  const open = controlled ? controlledOpen : internalOpen;
  const setOpen = value => { if (controlled) onOpenChange?.(value); else setInternalOpen(value); };
  const [busy, setBusy] = useState(false);
  const cancel = () => { if (!busy) setOpen(false); };
  return <Dialog open={open} onOpenChange={value => { if (!busy) setOpen(value); }}>
    {(!controlled || showTrigger) && (
      <DialogTrigger render={<Button className="eh-new-request" onClick={() => setOpen(true)} />}>
        New request
      </DialogTrigger>
    )}
    <DialogContent initialFocus={false} className="extra-hours eh-guided-panel" showCloseButton={!busy}>
      <header><DialogTitle>New extra-hours request</DialogTitle><DialogDescription>Select a student, enter request details and review before submitting.</DialogDescription></header>
      {open && <Journey onCancel={cancel} onBusy={setBusy} initialStudentId={initialStudentId} initialTermId={initialTermId} bachelorCourses={bachelorCourses} onBachelorSubmitted={onBachelorSubmitted} preselectedCourseIds={preselectedCourseIds} />}
    </DialogContent>
  </Dialog>;
}
