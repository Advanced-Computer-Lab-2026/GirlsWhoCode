import { toast } from "sonner";
import { SchedulingInlineSkeleton } from './SchedulingWorkspaceSkeleton.jsx';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { getDraftSlotOptions, changeDraftSlotGroup } from '@/api/sprint2Scheduling';
import { assignmentComponents, meetingsOverlap } from './slotAssignmentSelection';
import { DAYS } from '@/features/course-offerings/offeringPresentation';

export function AdvisingSlotChangePanel({ studentId, termId, onChanged }) {
  const [revision, setRevision] = useState(0);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [chosen, setChosen] = useState('');
  const [componentType, setComponentType] = useState('');
  const [targetGroup, setTargetGroup] = useState('');
  const [pending, setPending] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    getDraftSlotOptions(studentId, termId, { signal: controller.signal })
      .then(result => { if (!controller.signal.aborted) { setData(result.data); setLoading(false); setError(''); setChosen(''); setComponentType(''); setTargetGroup(''); } })
      .catch(err => { if (!controller.signal.aborted) { setLoading(false); setError(err.message ?? 'Unable to load slot assignments.'); } });
    return () => controller.abort();
  }, [studentId, termId, revision]);
  const course = data?.courses.find(c => c.courseOfferingId === chosen);
  const components = assignmentComponents(course).filter(c => c.locked);
  const component = components.find(c => c.type === componentType);
  const oldGroup = component?.groups.find(g => g.assigned);
  const otherSlots = (data?.courses ?? []).flatMap(c => c.slots.filter(s => c.assignedSlotIds.includes(s.slotId) &&
    !(c.courseOfferingId === chosen && s.type === componentType)));
  const alternatives = component?.groups.filter(g => !g.assigned).map(g => ({
    ...g,
    blocked: g.full || g.meetings.some((s, i) => g.meetings.slice(0, i).some(o => meetingsOverlap(s, o))) ||
      g.meetings.some(s => otherSlots.some(o => meetingsOverlap(s, o))),
  })) ?? [];
  const group = alternatives.find(g => String(g.number) === targetGroup);
  async function submit(event) {
    event.preventDefault();
    if (pending || !group || group.blocked || !oldGroup || !data) return;
    setPending(true); setError(''); setSuccess('');
    try {
      await changeDraftSlotGroup(studentId, termId, chosen, {
        componentType, newSlotIds: group.meetings.map(s => s.slotId), expectedUpdatedAt: data.updatedAt,
      });
      setSuccess(`${componentType} group changed successfully.`);
      toast.success(`${componentType} group changed successfully.`);
      onChanged?.();
      setRevision(v => v + 1);
    } catch (err) {
      setError(err.message ?? 'Could not change the assigned group.');
    } finally { setPending(false); }
  }
  return <Card className="space-y-4 p-4 sm:p-5">
    <div><h2 className="text-lg font-semibold">Change assigned group</h2>
      <p className="text-sm text-muted-foreground">Replace one existing lecture, tutorial, or lab group. All other assignments are preserved.</p></div>
    {loading && <SchedulingInlineSkeleton count={2} />}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

    {!loading && !data && <Button type="button" variant="outline" onClick={() => { setLoading(true); setRevision(v => v + 1); }}>Retry</Button>}
    {data && <form className="space-y-4" onSubmit={submit}>
      <label className="block space-y-1 text-sm font-medium">Course
        <select className="w-full rounded-md border bg-background p-2" value={chosen} disabled={pending} onChange={e => { setChosen(e.target.value); setComponentType(''); setTargetGroup(''); setError(''); setSuccess(''); }}>
          <option value="">Select a course</option>
          {data.courses.filter(c => c.assignedSlotIds.length).map(c => <option key={c.courseOfferingId} value={c.courseOfferingId}>{c.courseCode} — {c.name}</option>)}
        </select>
      </label>
      {course && <label className="block space-y-1 text-sm font-medium">Assigned component
        <select className="w-full rounded-md border bg-background p-2" value={componentType} disabled={pending} onChange={e => { setComponentType(e.target.value); setTargetGroup(''); setError(''); }}>
          <option value="">Select a component</option>
          {components.map(c => <option key={c.type} value={c.type}>{c.type}</option>)}
        </select>
      </label>}
      {component && <div className="space-y-2 text-sm">
        <p><strong>Current:</strong> {componentType} Group {oldGroup?.number}</p>
        {oldGroup?.meetings.map(m => <p key={m.slotId} className="text-muted-foreground">{DAYS[m.day - 1]} {m.startTime}–{m.endTime} · {m.room}</p>)}
        <label className="block space-y-1 font-medium">Replacement group
          <select className="w-full rounded-md border bg-background p-2" value={targetGroup} disabled={pending} onChange={e => setTargetGroup(e.target.value)}>
            <option value="">Choose an alternative group</option>
            {alternatives.map(g => <option key={g.number} value={g.number} disabled={g.blocked}>
              Group {g.number}{g.blocked ? ' — Full or timetable conflict' : ` — ${g.remaining} seats remaining`}
            </option>)}
          </select>
        </label>
        {group && group.meetings.map(m => <p key={m.slotId} className="text-muted-foreground">{DAYS[m.day - 1]} {m.startTime}–{m.endTime} · {m.room}</p>)}
        {!alternatives.length && <p>No alternative groups are offered for this component.</p>}
      </div>}
      <Button type="submit" disabled={pending || !group || group.blocked || !course?.isPublished || Boolean(course.timetableWarnings?.length)}>
        {pending ? 'Changing group…' : 'Change group'}
      </Button>
    </form>}
  </Card>;
}
