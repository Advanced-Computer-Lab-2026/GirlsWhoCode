import { SchedulingInlineSkeleton } from './SchedulingWorkspaceSkeleton.jsx';
import { DAY_NAMES as dayNames } from '@/lib/weekdays';
import { useEffect, useState } from 'react';
import { CalendarClock } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { getAdvisingEligibleCourses, getAdvisingAvailableSlots } from '../../api/studentFeatures.js';
import { isBachelorProjectCourse } from './slotCoursePolicy.js';

const typeLabels = { LECTURE: 'Lecture', TUTORIAL: 'Tutorial', LAB: 'Lab' };
function messageFrom(error) {
  return error.response?.data?.error?.message || 'Unable to load the selected course slots.';
}

export function AdvisingAvailableSlotsPanel({ studentId, termId, schedule }) {
  const [reload, setReload] = useState(0);
  const [chosen, setChosen] = useState('');
  const [list, setList] = useState({ status: 'loading', courses: [], error: '' });
  const [result, setResult] = useState({ status: 'idle', slots: [], error: '' });
  // Reset when the selected student/term changes: this component is keyed by the parent.
  useEffect(() => {
    if (!studentId || !termId || schedule?.state !== 'DRAFT') return undefined;
    const controller = new AbortController();
    getAdvisingEligibleCourses(studentId, termId, { signal: controller.signal })
      .then(data => {
        if (!controller.signal.aborted) setList({ status: 'success', courses: data.courses, error: '' });
      })
      .catch(error => {
        if (!controller.signal.aborted) setList({ status: 'error', courses: [], error: messageFrom(error) });
      });
    return () => controller.abort();
  }, [studentId, termId, schedule?.state, reload]);

  useEffect(() => {
    if (!chosen) return undefined;
    const controller = new AbortController();
    getAdvisingAvailableSlots(studentId, chosen, termId, { signal: controller.signal })
      .then(data => {
        if (!controller.signal.aborted) setResult({ status: 'success', slots: data.slots, error: '' });
      })
      .catch(error => {
        if (!controller.signal.aborted) setResult({ status: 'error', slots: [], error: messageFrom(error) });
      });
    return () => controller.abort();
  }, [studentId, termId, chosen, reload]);

  if (!schedule) return <Card className="p-5 text-sm text-muted-foreground">Create an advising draft to view available slots.</Card>;
  if (schedule.state !== 'DRAFT') return <Card className="p-5 text-sm text-muted-foreground">Slot planning is available while the advising draft is open.</Card>;
  return (
    <Card className="space-y-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-3">
        <div className="flex items-center gap-2">
          <CalendarClock className="size-4 text-primary" aria-hidden="true" />
          <h2 className="text-base font-semibold">Available Lecture, Tutorial and Lab Slots</h2>
        </div>
        {(list.status === 'error' || result.status === 'error') && (
            <Button type="button" size="sm" variant="outline" onClick={() => { setList({ status: 'loading', courses: [], error: '' }); setResult({ status: 'loading', slots: [], error: '' }); setReload(n => n + 1); }}>
              Try again
            </Button>
        )}
      </div>
      <p className="text-xs text-muted-foreground">Select a course eligible for this student and term. Viewing slots does not reserve a seat.</p>
      {list.status === 'loading' && <SchedulingInlineSkeleton count={3} />}
      {list.status === 'error' && <p role="alert" className="text-sm text-destructive">{list.error}</p>}
      {list.status === 'success' && list.courses.length === 0 && <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">No other eligible courses are available for this student and term.</p>}
      {list.status === 'success' && list.courses.length > 0 && (
        <div className="space-y-2">
          <label htmlFor="advising-slot-course" className="text-sm font-medium">Choose an eligible course</label>
          <select id="advising-slot-course" value={chosen} onChange={event => { setChosen(event.target.value); setResult({status: 'loading', slots: [], error: ''}); }} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <option value="">Select a course…</option>
            {list.courses.map(course => {
  const isBachelor = isBachelorProjectCourse(course);

  return (
    <option
      key={course.courseOfferingId}
      value={course.courseOfferingId}
      disabled={isBachelor}
      className={isBachelor ? "mai-bachelor-slot-disabled" : undefined}
    >
      {course.courseCode} — {course.name}
      {isBachelor ? " (No manual slots required)" : ""}
    </option>
  );
})}
          </select>
        </div>
      )}
      {!chosen && list.status === 'success' && list.courses.length > 0 && <p className="text-sm text-muted-foreground">Choose a course to view its available lecture, tutorial and lab groups.</p>}
      {chosen && result.status === 'loading' && <SchedulingInlineSkeleton count={3} />}
      {chosen && result.status === 'error' && <p role="alert" className="text-sm text-destructive">{result.error}</p>}
      {chosen && result.status === 'success' && result.slots.length === 0 && <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">No slots have been configured for this offering.</p>}
      {chosen && result.status === 'success' && result.slots.length > 0 && (
        <div className="space-y-2">
          <Badge variant="outline">{result.slots.length} slots</Badge>
          <div className="divide-y divide-border/60">
            {result.slots.map(slot => <div key={slot.slotId} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="space-y-1">
                <p className="text-sm font-semibold text-foreground">{typeLabels[slot.type] ?? slot.type} · Group {slot.groupNumber}</p>
                <p className="text-xs text-muted-foreground">{dayNames[slot.day - 1] ?? `Day ${slot.day}`} · {slot.startTime}–{slot.endTime} · {slot.room}</p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-sm text-foreground">{slot.remainingCapacity} / {slot.maximumCapacity} seats remaining</span>
                <Badge variant={slot.isFull ? 'destructive' : 'secondary'}>{slot.isFull ? 'Full' : 'Available'}</Badge>
              </div>
            </div>)}
          </div>
        </div>
      )}
      <p className="text-xs text-muted-foreground">Assigning slots and updating capacity belong to Requirement 76.</p>
    </Card>
  );
}
