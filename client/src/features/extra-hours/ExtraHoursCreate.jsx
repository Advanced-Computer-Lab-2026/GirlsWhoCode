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

function RequestForm({ context }) {
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const controller = useRef(null);
  useEffect(() => () => controller.current?.abort(), []);
  const { register, control, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(extraHoursFormSchema), defaultValues: { courses: Object.fromEntries(context.courses.map(course => [course.courseId, { selected: false, hours: course.creditHours }])) },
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
  const checks = context.eligibility.checks;
  return <form className="space-y-4" onSubmit={event => handleSubmit(submit)(event)}>
    <div className="eh-eligibility space-y-2 text-sm">
      <h2 className="eh-section-title">Student & eligibility</h2><p className="font-medium">{context.studentName ?? 'Student'} · {context.studentNumber} · {context.termLabel}</p>
      <EligibilityChecks checks={checks} eligible={context.eligibility.eligible} />
      <p className="text-muted-foreground">{checks.policyNote}</p>
      <p className="text-muted-foreground">Requests within the three-hour ceiling can proceed if all other checks pass. Requests needing the graduating-student exception are blocked until current plan applicability can be established.</p>
    </div>
    {checks.probation && <p role="alert" className="text-sm text-destructive">Probation students cannot receive extra hours.</p>}
    <h2 className="eh-section-title">Select courses & extra hours</h2>
    {!context.courses.length ? <p className="rounded-md border border-border p-4 text-sm">No eligible courses are available for a new request. Check published offerings, prerequisites and existing active requests, or return to the student’s schedule.</p> : <>
      <p className="text-sm text-muted-foreground">Select courses and specify the extra hours to charge for each. Requested hours may cover part of a course, up to its credit hours. The server checks the full projected course load.</p>
      <div className="eh-table-wrap eh-course-selection"><Table aria-label="Select courses for extra hours"><TableHeader><TableRow>
        {['Select course', 'Credits', 'Category', 'Price / hour', 'Requested extra hours', 'Subtotal'].map(label => <TableHead key={label}>{label}</TableHead>)}
      </TableRow></TableHeader><TableBody>{context.courses.map(course => <TableRow key={course.courseId} data-selected={Boolean(values?.[course.courseId]?.selected)}>
        <TableCell><label className="eh-course-option"><input type="checkbox" {...register(`courses.${course.courseId}.selected`)} disabled={isSubmitting || checks.probation} /><span className="eh-course-information"><span className="eh-course-code">{course.courseCode}</span><span className="eh-course-name">{course.name}</span></span></label></TableCell>
        <TableCell>{course.creditHours}</TableCell><TableCell><RequestBadge value={course.courseCategory} /></TableCell><TableCell>{money(course.pricePerHourPiasters)}</TableCell>
        <TableCell><input className={`${fieldClass} eh-hours-input`} aria-invalid={Boolean(errors.courses?.[course.courseId]?.hours)} type="number" min="0.01" max={course.creditHours} step="0.01" aria-label={`Requested extra hours for ${course.courseCode}`} {...register(`courses.${course.courseId}.hours`)} disabled={isSubmitting || checks.probation || !values?.[course.courseId]?.selected} />
          {errors.courses?.[course.courseId]?.hours && <p className="text-xs text-destructive">{errors.courses[course.courseId].hours.message}</p>}
        </TableCell><TableCell>{values?.[course.courseId]?.selected ? money((Number(values[course.courseId].hours) || 0) * course.pricePerHourPiasters) : '—'}</TableCell>
      </TableRow>)}</TableBody></Table></div>
      <div className="eh-cost-summary" aria-live="polite" aria-label="Estimated request cost"><div className="eh-summary-selection"><span>Selected courses</span><strong>{selected.length} {selected.length === 1 ? 'course' : 'courses'} · {totalHours} extra {totalHours === 1 ? 'hour' : 'hours'}</strong></div>{[...new Set(selected.map(course => course.courseCategory))].map(category => <div key={category}><span>{category.replaceAll('_', ' ')} courses</span><strong>{money(selected.filter(course => course.courseCategory === category).reduce((sum, course) => sum + (Number(values[course.courseId].hours) || 0) * course.pricePerHourPiasters, 0))}</strong></div>)}<div className="eh-summary-total"><span>Estimated total</span><strong>{money(total)}</strong></div></div>
      {errors.root && <p role="alert" className="text-sm text-destructive">{errors.root.message}</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="eh-request-actions"><Button type="submit" disabled={isSubmitting || checks.probation || !selected.length}>{isSubmitting ? 'Submitting…' : 'Submit extra-hours request'}</Button>
        <RequestLink to={`/advisor/students/${context.studentId}/scheduling-review`}>Return to scheduling</RequestLink></div>
    </>}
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
    <RequestHeader title="Request extra hours" subtitle="Select an academic term, review eligibility and choose the courses to include." back="/advisor/extra-hours" />
    {terms.loading ? <p role="status">Loading terms…</p> : terms.error ? <div role="alert">{terms.error}<Button onClick={terms.retry}>Retry terms</Button></div> : !terms.data.data.length ? <p>No academic terms are available. Ask the Administrator to configure a term.</p> :
      <label className="block max-w-sm space-y-1 text-sm">Academic term<select className={fieldClass} value={termId} onChange={event => setSearch(event.target.value ? { termId: event.target.value } : {})}>
        <option value="">Choose a term</option>{terms.data.data.map(term => <option key={term._id ?? term.id} value={term._id ?? term.id}>{term.academicYear} {term.season}</option>)}
      </select></label>}
    {termId ? <Context key={`${studentId}:${termId}`} studentId={studentId} termId={termId} /> : <p className="text-sm text-muted-foreground">Choose the term containing the student’s editable advising draft.</p>}
  </section>;
}
