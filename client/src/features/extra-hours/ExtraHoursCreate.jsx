import { createPortal } from 'react-dom';
import { RequestHeader, RequestLink, RequestBadge, EligibilityChecks } from './ExtraHoursUI.jsx';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { extraHoursFormSchema } from './formSchemas.js';
import { createExtraHours, getExtraHoursContext, getExtraHoursTerms } from '../../api/extraHours.js';
import { Button } from '../../components/ui/button.jsx';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../components/ui/table.jsx';
import { useExtraHoursResource } from './useExtraHoursResource.js';
import { fieldClass, money, submissionErrorMessage } from './presentation.js';

export function RequestForm({ context, guided = false, step = 2, onStep, onCancel, onBusy, actionsContainer }) {
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const controller = useRef(null);
  const submitting = useRef(false);
  useEffect(() => () => controller.current?.abort(), []);
  const { register, control, handleSubmit, formState: { errors, isSubmitting, isValid } } = useForm({
    mode: 'onChange', resolver: zodResolver(extraHoursFormSchema), defaultValues: { courses: Object.fromEntries(context.courses.map(course => [course.courseId, { selected: false, hours: course.creditHours }])) },
  });
  const values = useWatch({ control, name: 'courses' });
  const selected = context.courses.filter(course => values?.[course.courseId]?.selected);
  const totalHours = selected.reduce((sum, course) => sum + (Number(values[course.courseId].hours) || 0), 0);
  const total = selected.reduce((sum, course) => sum + (Number(values[course.courseId].hours) || 0) * course.pricePerHourPiasters, 0);
  const submit = async data => {
    if (controller.current) return;
    setError('');
    const operation = new AbortController(); controller.current = operation;
    const requestedCourses = Object.entries(data.courses).filter(([, item]) => item.selected).map(([courseId, item]) => ({ courseId, requestedHours: item.hours }));
    try {
      const response = await createExtraHours({ studentId: context.studentId, termId: context.termId, requestedCourses }, { signal: operation.signal });
      if (!operation.signal.aborted) navigate(`/advisor/extra-hours/${response.data.id}`, { replace: true });
    } catch (failure) { if (!operation.signal.aborted) setError(submissionErrorMessage(failure)); }
    finally { if (controller.current === operation) controller.current = null; }
  };
  useEffect(() => { onBusy?.(isSubmitting); }, [isSubmitting, onBusy]);
  const checks = context.eligibility.checks;
  const valid = isValid && !checks.probation && selected.every(course => Number(values[course.courseId].hours) <= course.creditHours);
  const review = guided && step === 3;
  const actions = <div className="eh-guided-actions"><Button type="button" variant="outline" disabled={isSubmitting} onClick={() => onStep(review ? 2 : 1)}>Back</Button><Button type="button" variant="ghost" disabled={isSubmitting} onClick={onCancel}>Cancel</Button><Button type="submit" form="eh-guided-request-form" disabled={isSubmitting || !valid || !selected.length}>{isSubmitting ? 'Submitting…' : review ? 'Submit Request' : 'Next'}</Button></div>;
  return <form id={guided ? 'eh-guided-request-form' : undefined} className="space-y-4" onSubmit={async event => {
    event.preventDefault();
    if (submitting.current) return;
    if (guided && !review) return handleSubmit(() => onStep(3))(event);
    // Lock before async validation so rapid submits cannot reset the pending state.
    submitting.current = true;
    try { return await handleSubmit(submit)(event); }
    finally { submitting.current = false; }
  }}>
    <div hidden={review} className="eh-eligibility space-y-2 text-sm">
      {!guided && <><h2 className="eh-section-title">Student & eligibility</h2><p className="font-medium">{context.studentName ?? 'Student'} · {context.studentNumber} · {context.termLabel}</p></>}
      {guided ? <details><summary>View eligibility checks</summary><EligibilityChecks checks={checks} eligible={context.eligibility.eligible} /></details> : <EligibilityChecks checks={checks} eligible={context.eligibility.eligible} />}
    </div>
    {checks.probation && <p role="alert" className="text-sm text-destructive">Probation students cannot receive extra hours.</p>}
    <h2 hidden={review} className="eh-section-title">{review ? 'Review request' : 'Select courses & extra hours'}</h2>
    {review && <p className="eh-selected-student"><strong>{context.studentName}</strong> · Student ID: {context.studentNumber}<br />Semester: {context.termLabel}</p>}
    {!context.courses.length ? <p className="rounded-md border border-border p-4 text-sm">No eligible courses are available for a new request. Check published offerings, prerequisites and existing active requests, or return to the student’s schedule.</p> : <>
      <p hidden={review} className="text-sm text-muted-foreground">{guided ? 'Choose courses and enter up to each course’s credit hours. Eligibility is checked again on submission.' : 'Select courses and specify the extra hours to charge for each. Requested hours may cover part of a course, up to its credit hours. Eligibility is checked against your full selected course load.'}</p>
      <div hidden={review} className="eh-table-wrap eh-course-selection"><Table aria-label="Select courses for extra hours"><TableHeader><TableRow>
        {['Select course', 'Credits', 'Category', 'Price / hour', 'Requested extra hours', 'Subtotal'].map(label => <TableHead key={label}>{label}</TableHead>)}
      </TableRow></TableHeader><TableBody>{context.courses.map(course => <TableRow key={course.courseId} data-selected={Boolean(values?.[course.courseId]?.selected)}>
        <TableCell><label className="eh-course-option"><input type="checkbox" {...register(`courses.${course.courseId}.selected`)} disabled={isSubmitting || checks.probation} /><span className="eh-course-information"><span className="eh-course-code">{course.courseCode}</span><span className="eh-course-name">{course.name}</span></span></label></TableCell>
        <TableCell>{course.creditHours}</TableCell><TableCell><RequestBadge value={course.courseCategory} /></TableCell><TableCell>{money(course.pricePerHourPiasters)}</TableCell>
        <TableCell><input className={`${fieldClass} eh-hours-input`} aria-invalid={Boolean(errors.courses?.[course.courseId]?.hours) || (guided && Number(values?.[course.courseId]?.hours) > course.creditHours)} type="number" min="0.01" max={course.creditHours} step="0.01" aria-label={`Requested extra hours for ${course.courseCode}`} {...register(`courses.${course.courseId}.hours`)} disabled={isSubmitting || checks.probation || !values?.[course.courseId]?.selected} />
          {guided && values?.[course.courseId]?.selected && Number(values[course.courseId].hours) > course.creditHours && <p className="text-xs text-destructive">Use at most {course.creditHours} hours for this course.</p>}
          {errors.courses?.[course.courseId]?.hours && <p className="text-xs text-destructive">{errors.courses[course.courseId].hours.message}</p>}
        </TableCell><TableCell>{values?.[course.courseId]?.selected ? money((Number(values[course.courseId].hours) || 0) * course.pricePerHourPiasters) : '—'}</TableCell>
      </TableRow>)}</TableBody></Table></div>
      {review && <ul className="eh-review-courses">{selected.map(course => <li key={course.courseId}><strong>{course.courseCode} · {course.name}</strong><span>{values[course.courseId].hours} hours × {money(course.pricePerHourPiasters)} · {money(Number(values[course.courseId].hours) * course.pricePerHourPiasters)}</span></li>)}</ul>}
      <div className="eh-cost-summary" aria-live="polite" aria-label="Estimated request cost"><div className="eh-summary-selection"><span>Selected courses</span><strong>{selected.length} {selected.length === 1 ? 'course' : 'courses'} · {totalHours} extra {totalHours === 1 ? 'hour' : 'hours'}</strong></div>{[...new Set(selected.map(course => course.courseCategory))].map(category => <div key={category}><span>{category.replaceAll('_', ' ')} courses</span><strong>{money(selected.filter(course => course.courseCategory === category).reduce((sum, course) => sum + (Number(values[course.courseId].hours) || 0) * course.pricePerHourPiasters, 0))}</strong></div>)}<div className="eh-summary-total"><span>Estimated total</span><strong>{money(total)}</strong></div></div>
      {errors.root && <p role="alert" className="text-sm text-destructive">{errors.root.message}</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {guided ? null : <div className="eh-request-actions"><Button type="submit" disabled={isSubmitting || checks.probation || !selected.length}>{isSubmitting ? 'Submitting…' : 'Submit extra-hours request'}</Button>
        <RequestLink to={`/advisor/students/${context.studentId}/scheduling-review`}>Return to scheduling</RequestLink></div>}
    </>}
    {guided && (actionsContainer ? createPortal(actions, actionsContainer) : actions)}
  </form>;
}

function Context({ studentId, termId }) {
  const loader = useCallback(signal => getExtraHoursContext(studentId, termId, { signal }), [studentId, termId]);
  const resource = useExtraHoursResource(loader);
  if (resource.loading) return <p role="status">Loading student eligibility and courses…</p>;
  if (resource.error) return <div role="alert" className="space-y-2"><p>{resource.error}</p><Button variant="outline" onClick={resource.retry}>Try again</Button><p><RequestLink to={`/advisor/students/${studentId}/scheduling-review`}>Open scheduling review</RequestLink></p></div>;
  return <RequestForm key={`${studentId}:${termId}`} context={resource.data.data} />;
}

export function ExtraHoursCreate() {
  const { studentId } = useParams();
  const [search, setSearch] = useSearchParams();
  const termId = search.get('termId') ?? '';
  const termLoader = useCallback(signal => getExtraHoursTerms({ signal }), []);
  const terms = useExtraHoursResource(termLoader);
  return <section className="extra-hours space-y-4">
    <RequestHeader title="Request extra hours" subtitle="Select an academic term, review eligibility and choose the courses to include." back="/advisor/extra-hours" backButton />
    {terms.loading ? <p role="status">Loading terms…</p> : terms.error ? <div role="alert">{terms.error}<Button onClick={terms.retry}>Retry terms</Button></div> : !terms.data.data.length ? <p>No academic terms are available. Ask the Administrator to configure a term.</p> :
      <div className="eh-term-field"><label htmlFor="extra-hours-term">Academic term</label><select id="extra-hours-term" className={fieldClass} value={termId} onChange={event => setSearch(event.target.value ? { termId: event.target.value } : {})}>
        <option value="">Choose a term</option>{terms.data.data.map(term => <option key={term._id ?? term.id} value={term._id ?? term.id}>{term.academicYear} {term.season}</option>)}
      </select></div>}
    {termId ? <Context key={`${studentId}:${termId}`} studentId={studentId} termId={termId} /> : <p className="text-sm text-muted-foreground">Choose the term containing the student’s editable advising draft.</p>}
  </section>;
}
