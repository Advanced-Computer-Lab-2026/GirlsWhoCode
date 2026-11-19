import { useCallback, useEffect, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogTitle, DialogDescription, DialogTrigger } from '../../components/ui/dialog.jsx';
import { Button } from '../../components/ui/button.jsx';
import { listAdvisingStudents, getAdvisingStudent } from '../../api/advisingStudents.js';
import { getExtraHoursContext, getExtraHoursTerms } from '../../api/extraHours.js';
import { useExtraHoursResource } from './useExtraHoursResource.js';
import { RequestForm } from './ExtraHoursCreate.jsx';
import { fieldClass } from './presentation.js';

function Feedback({ resource }) {
  return resource.loading ? <p role="status">Loading…</p> : resource.error ? <div role="alert"><p>{resource.error}</p><Button variant="outline" onClick={resource.retry}>Try again</Button></div> : null;
}

function Details({ student, termId, step, onStep, onCancel, onBusy, actionsContainer, preselectedCourseIds = [], fromBachelorProject = false }) {
  const loader = useCallback(signal => getExtraHoursContext(student.id, termId, { signal }), [student.id, termId]);
  const resource = useExtraHoursResource(loader);
  return <><Feedback resource={resource} />{resource.data && <RequestForm context={resource.data.data} guided step={step} onStep={onStep} onCancel={onCancel} onBusy={onBusy} actionsContainer={actionsContainer} preselectedCourseIds={preselectedCourseIds} fromBachelorProject={fromBachelorProject} />}</>;
}

function Journey({ onCancel, onBusy, initialStudentId = '', initialTermId = '', preselectedCourseIds = [] }) {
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
  return <>
    <ol className="eh-guided-progress" aria-label="Request progress">{['Student', 'Request details', 'Review'].map((label, index) => <li key={label} aria-current={step === index + 1 ? 'step' : undefined}><span>{index + 1}</span>{label}</li>)}</ol>
    <div className="eh-guided-body" key="body">
      <h2 ref={heading} tabIndex={-1}>{step === 1 ? 'Select advising student' : step === 2 ? 'Request details' : 'Review and submit'}</h2>
      {prefillError && <p role="alert">{prefillError}</p>}
      <div hidden={step !== 1}>
        <p className="text-sm text-muted-foreground">Choose one of your assigned advising students. Eligibility and available courses are checked for the selected semester in the next step.</p>
        <label className="eh-guided-field">Search by name or student ID<input className={fieldClass} type="search" placeholder="Name or student ID…" value={search} onChange={event => setSearch(event.target.value)} /></label>
        {student && <p className="eh-selected-student">Selected: <strong>{student.fullName}</strong> · {student.studentNumber}</p>}
        <Feedback resource={students} />
        {students.data && <><fieldset className="eh-student-options"><legend className="sr-only">Assigned advising students</legend>{students.data.data.map(item => <label key={item.id}><input type="radio" name="extra-hours-student" disabled={item.advisingReason === 'probation'} data-selected={student?.id === item.id} checked={student?.id === item.id} onChange={() => { setStudent(item); setTermId(''); }} /><span><strong>{item.fullName}</strong><small>Student ID: {item.studentNumber}{item.advisingReason === 'probation' ? ' · Ineligible: probation students cannot receive extra hours.' : ''}</small></span></label>)}</fieldset>
          {!students.data.data.length && <p role="status">{query ? 'No assigned advising students match this search. Try a name or student ID.' : 'No assigned advising students are available. Only the assigned Advisor can create a request; contact the Coordinator to check assignments.'}</p>}
          <div className="eh-guided-pagination"><Button variant="outline" disabled={page <= 1 || students.loading} onClick={() => setPage(value => value - 1)}>Previous results</Button><span>Page {page}</span><Button variant="outline" disabled={page >= (students.data.meta?.totalPages ?? 1)} onClick={() => setPage(value => value + 1)}>More results</Button></div></>}

      </div>
      {student && <div hidden={step === 1}>
        <p hidden={step === 3} className="eh-selected-student"><strong>{student.fullName}</strong> · Student ID: {student.studentNumber}</p>
        <div hidden={step === 3}><Feedback resource={terms} />{terms.data && <label className="eh-guided-field">Semester<select disabled={busy} className={fieldClass} value={termId} onChange={event => setTermId(event.target.value)}><option value="">Choose a term</option>{terms.data.data.map(term => <option key={term._id ?? term.id} value={term._id ?? term.id}>{term.academicYear} {term.season}</option>)}</select></label>}{terms.data && !terms.data.data.length && <p>No academic terms are available. Ask the Administrator to configure a term.</p>}</div>
        {termId && <Details key={`${student.id}:${termId}`} student={student} termId={termId} step={step} onStep={setStep} onCancel={onCancel} onBusy={reportBusy} actionsContainer={actionsContainer} preselectedCourseIds={prefilled ? preselectedCourseIds : []} fromBachelorProject={prefilled} />}

      </div>}
    </div>
    <footer className="eh-guided-footer" ref={setActionsContainer}>
      <div className="eh-guided-fallback eh-guided-actions">
        {step > 1 && <Button variant="outline" disabled={busy} onClick={() => setStep(step - 1)}>Back</Button>}
        <Button variant="ghost" disabled={busy} onClick={onCancel}>Cancel</Button>
        <Button disabled={step !== 1 || !student} onClick={() => setStep(2)}>Next</Button>
      </div>
    </footer>
  </>;
}

export function ExtraHoursGuidedCreate({ open: controlledOpen, onOpenChange, initialStudentId = '', initialTermId = '', preselectedCourseIds = [], showTrigger = false }) {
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
      {open && <Journey onCancel={cancel} onBusy={setBusy} initialStudentId={initialStudentId} initialTermId={initialTermId} preselectedCourseIds={preselectedCourseIds} />}
    </DialogContent>
  </Dialog>;
}
