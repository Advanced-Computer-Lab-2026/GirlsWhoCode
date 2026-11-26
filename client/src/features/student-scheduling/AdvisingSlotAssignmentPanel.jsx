import { SchedulingInlineSkeleton } from './SchedulingWorkspaceSkeleton.jsx';
import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, LoaderCircle, LockKeyhole, TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { FIELD_CLASS, DAYS } from '@/features/course-offerings/offeringPresentation';
import { AdvisingErrorAlert } from '@/features/error-feedback/AdvisingErrorAlert';
import { OfferingFeedback } from '@/features/course-offerings/OfferingFeedback';
import { assignDraftSlots, getDraftSlotOptions } from '@/api/sprint2Scheduling';
import { AdvisingSlotChangePanel } from './AdvisingSlotChangePanel.jsx';
import { assignmentComponents, canAssignSelection, meetingsOverlap } from './slotAssignmentSelection';
import { isBachelorProjectCourse } from './slotCoursePolicy.js';
export function AdvisingSlotAssignmentPanel({ studentId, termId, onAssigned }) {
  const [revision, setRevision] = useState(0);
  const [options, setOptions] = useState({ status: 'loading', data: null, error: null });
  const [chosen, setChosen] = useState('');
  const [selected, setSelected] = useState([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);
  const request = useRef(null);
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    const controller = new AbortController();
    getDraftSlotOptions(studentId, termId, { signal: controller.signal }).then(response => {
      if (!controller.signal.aborted) {
        setOptions({ status: 'success', studentId, termId, data: response.data, error: null });
        setChosen(''); setSelected([]); setError(null);
      }
    }).catch(error => { if (!controller.signal.aborted) setOptions({ status: 'error', studentId, termId, data: null, error }); });
    return () => controller.abort();
  }, [studentId, termId, revision]);
  const visible = options.studentId === studentId && options.termId === termId ? options : { status: 'loading' };
  const course = visible.data?.courses.find(item => item.courseOfferingId === chosen);
  const components = assignmentComponents(course);
  const valid = canAssignSelection(course, selected);
  const selectedMeetings = course?.slots.filter(slot => selected.includes(slot.slotId)) ?? [];
  async function assign(event) {
    event.preventDefault();
    if (request.current || !valid) return;
    const controller = new AbortController(); request.current = controller;
    setPending(true); setError(null);
    try {
      await assignDraftSlots(studentId, termId, chosen, { slotIds: selected, expectedUpdatedAt: visible.data.updatedAt }, { signal: controller.signal });
      if (!controller.signal.aborted) onAssigned();
    } catch (error) { if (!controller.signal.aborted) setError(error); }
    finally { request.current = null; if (!controller.signal.aborted) setPending(false); }
  }
  return <><Card className="space-y-4 p-4 sm:p-5">
    <header className="space-y-1"><h2 className="text-lg font-semibold">Assign draft course slots</h2>
      <p className="text-sm text-muted-foreground">Choose groups only for missing components in a saved draft course. Existing assignments stay unchanged.</p></header>
    {visible.status === 'loading' && <SchedulingInlineSkeleton count={3} />}
    {visible.error && <AdvisingErrorAlert error={visible.error} title="Couldn’t load available slots" message="Reload the draft options to check available slots." />}
    {visible.status === 'error' && <Button type="button" variant="outline" onClick={() => { setOptions({ status: 'loading', data: null, error: null }); setSelected([]); setRevision(value => value + 1); }}>Reload draft options</Button>}
    {visible.data && <p className="rounded-lg bg-muted p-3 text-sm"><strong>Student:</strong> {visible.data.student.fullName ?? visible.data.student.studentNumber} · {visible.data.student.studentNumber}{visible.data.academicTerm && <> · {visible.data.academicTerm.academicYear} {visible.data.academicTerm.season}</>}</p>}
    {visible.data && !visible.data.courses.length && <OfferingFeedback>No courses are saved in this draft. Add mandatory or selected courses through Requirement 63 or 71 first.</OfferingFeedback>}
    {visible.data?.courses.length > 0 && <form onSubmit={assign} aria-busy={pending}><fieldset disabled={pending} className="space-y-4">
      <legend className="sr-only">Initial slot assignment</legend>
     <label className="block max-w-xl space-y-1 text-sm font-medium">
  Saved draft course

  <select
    className={FIELD_CLASS}
    required
    value={chosen}
    onChange={event => {
      setChosen(event.target.value);
      setSelected([]);
      setError(null);
    }}
  >
    <option value="">Select a saved course</option>

    {visible.data.courses.map(course => {
      const isBachelor = isBachelorProjectCourse(course);

      return (
        <option
          key={course.courseOfferingId}
          value={course.courseOfferingId}
          disabled={isBachelor}
          className={
            isBachelor
              ? "mai-bachelor-slot-disabled"
              : undefined
          }
        >
          {course.courseCode} — {course.name}
          {isBachelor ? " (No manual slots required)" : ""}
        </option>
      );
    })}
  </select>
</label>
      {course && !course.isPublished && <OfferingFeedback kind="warning">This offering is unpublished and cannot receive assignments.</OfferingFeedback>}
      {course?.timetableWarnings?.length > 0 && <OfferingFeedback kind="warning">Room or instructor conflicts must be resolved before this offering can receive assignments.</OfferingFeedback>}
      {course && <p className="text-sm">Required: {components.map(item=>item.type).join(', ')}. Each missing component needs exactly one complete group.</p>}
      {components.length > 0 && components.every(component=>component.locked) && <OfferingFeedback kind="success">All component types already have assignments. No new slots can be added here. Changing or removing them belongs to Requirements 77/78.</OfferingFeedback>}
      {components.map(component => <section key={component.type} aria-label={`${component.type} groups`} className="space-y-3 rounded-lg border border-border p-3 sm:p-4">
        <h3 className="flex items-center gap-2 font-semibold">{component.type}{component.locked ? <><LockKeyhole className="size-4" aria-hidden="true" /><span className="text-sm font-normal">Already assigned · preserved</span></> : <span className="text-sm font-normal text-muted-foreground">Required · select one group</span>}</h3>
        {component.locked && <p className="text-sm text-muted-foreground">This component cannot be changed through Req76. Only your actual assigned group is checked; alternative groups are disabled.</p>}
        <ul className="grid gap-2 lg:grid-cols-2">{component.groups.map(group => {
          const isSelected = !component.locked && group.meetings.every(slot=>selected.includes(slot.slotId));
          const selectedClash = !isSelected && group.meetings.some(slot=>selectedMeetings.filter(other=>other.type!==component.type).some(other=>meetingsOverlap(slot,other)));
          const blocked = component.locked || group.full || group.conflict || selectedClash || !course.isPublished || Boolean(course.timetableWarnings?.length);
          return <li key={group.number}><label className={`flex h-full items-start gap-3 rounded-lg border p-3 text-sm ${group.assigned ? 'border-border bg-muted' : isSelected ? 'border-primary bg-primary/5' : 'border-border'}`}>
            <input className="mt-1" type="checkbox" aria-label={`${component.type} group ${group.number}${group.assigned ? ', already assigned' : ''}`} checked={group.assigned || isSelected} disabled={blocked}
              onChange={event => { if (blocked) return; setSelected(ids => { const retained = ids.filter(id=>!course.slots.some(item=>item.slotId===id&&item.type===component.type)); return event.target.checked ? [...retained,...group.meetings.map(item=>item.slotId)] : retained; }); }} />
            <span className="min-w-0 space-y-1"><span className="block font-medium">{component.type} · Group {group.number}</span>
              {group.meetings.map(meeting=><span className="block" key={meeting.slotId}>{DAYS[meeting.day-1]} {meeting.startTime}–{meeting.endTime} · {meeting.room}<span className="block text-muted-foreground">{meeting.remainingCapacity} remaining / {meeting.maximumCapacity ?? '—'} seats</span></span>)}
              <span className={`flex items-center gap-1 text-xs ${!group.assigned&&(group.full||group.conflict||selectedClash) ? 'text-amber-800 dark:text-amber-300' : 'text-muted-foreground'}`}>
                {group.assigned ? <CheckCircle2 className="size-3" aria-hidden="true" /> : (group.full||group.conflict||selectedClash) ? <TriangleAlert className="size-3" aria-hidden="true" /> : null}
                {group.assigned ? 'Already assigned — preserved' : component.locked ? 'Alternative group — use Req77 to change' : group.full ? 'Full — no remaining seats' : group.conflict||selectedClash ? 'Timetable conflict — unavailable' : isSelected ? 'Selected — not yet saved' : 'Available'}
              </span></span>
          </label></li>;
        })}</ul>
      </section>)}
      {selected.length > 0 && <OfferingFeedback><p>{selected.length} new slot(s) selected. Existing assignments will be preserved.</p><ul>{selectedMeetings.map(slot=><li key={slot.slotId}>{slot.type} group {slot.groupNumber} · {DAYS[slot.day-1]} {slot.startTime}–{slot.endTime} · {slot.room}</li>)}</ul></OfferingFeedback>}
      <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4"><Button type="submit" disabled={!valid}>{pending ? <><LoaderCircle className="size-4 animate-spin" aria-hidden="true" />Assigning slots…</> : 'Assign selected slots'}</Button>{course&&!selected.length&&<p className="text-sm text-muted-foreground">Select a group for a missing component to continue.</p>}</div>
    </fieldset></form>}
    {error && <AdvisingErrorAlert error={error} title="Slot assignment needs attention" message="Refresh the schedule and check whether your assignment was saved before submitting again." />}
  </Card><AdvisingSlotChangePanel studentId={studentId} termId={termId} onChanged={onAssigned} /></>;
}
