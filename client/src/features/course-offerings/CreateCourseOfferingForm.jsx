import { LoaderCircle, Plus, Save, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { createOffering } from '@/api/courseOfferingsApi';
import { EligibleGroupsFields, OfferingError, SlotFields } from './CourseOfferingFields';
import { OfferingLookupSelect } from './OfferingLookupSelect';
import { useOfferingLookups } from './useOfferingLookups';
import { toEligibleGroups, toSlotInput } from './offeringFormValues';

const newSlot = () => ({ key: crypto.randomUUID(), type: 'LECTURE', groupNumber: 1,
  instructorIds: [], day: 1, startTime: '09:00', endTime: '11:00', room: '', maximumCapacity: 30 });

export function CreateCourseOfferingForm() {
  const navigate = useNavigate();
  const lookups = useOfferingLookups();
  const [courseId, setCourseId] = useState('');
  const [termId, setTermId] = useState('');
  const [groups, setGroups] = useState(() => [{ key: crypto.randomUUID(), major: '', semester: 1 }]);
  const [slots, setSlots] = useState(() => [newSlot()]);
  const [isPublished, setIsPublished] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);
  const request = useRef(null);
  useEffect(() => () => request.current?.abort(), []);
  async function submit(event) {
    event.preventDefault();
    if (request.current || !selectionReady) return;
    const controller = new AbortController();
    request.current = controller;
    setPending(true); setError(null);
    try {
      const response = await createOffering({
        courseId: courseId.trim(), termId: termId.trim(), isPublished,
        eligibleGroups: toEligibleGroups(groups), slots: slots.map(toSlotInput),
      }, { signal: controller.signal });
      if (!controller.signal.aborted) navigate(`/admin/course-offerings/view?${new URLSearchParams({ termId: response.data.academicTermId, offeringId: response.data._id })}`, { state: { courseOfferingCreated: true } });
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure);
    } finally {
      if (!controller.signal.aborted) setPending(false);
      request.current = null;
    }
  }
  const selectionReady = ['courses', 'terms', 'instructors'].every(key => lookups[key].status === 'success')
    && lookups.courses.values.some(course => course._id === courseId)
    && lookups.terms.values.some(term => term._id === termId)
    && slots.every(slot => slot.instructorIds.length > 0 && slot.instructorIds.every(id => lookups.instructors.values.some(instructor => instructor._id === id)));
  const lookupProps = key => ({ status: lookups[key].status, failure: lookups[key].error, retry: lookups.retry, error });
  return <section className="space-y-4" aria-label="Create course offering">
    <form onSubmit={submit} aria-busy={pending}>
      <fieldset disabled={pending} className="space-y-6">
        <legend className="sr-only">New course offering</legend>
        <section aria-label="Course and term" className="space-y-4 rounded-lg border border-border bg-card p-4">
          <h2 className="text-lg font-semibold">Course and academic term</h2>
          <div className="grid gap-4 sm:grid-cols-2">
          <OfferingLookupSelect {...lookupProps('courses')} label="Catalogue course" field="body.courseId" value={courseId} onChange={setCourseId}
            options={lookups.courses.values.map(course => ({value:course._id, label:`${course.courseCode} — ${course.name}`}))} />
          <OfferingLookupSelect {...lookupProps('terms')} label="Academic term" field="body.termId" value={termId} onChange={setTermId}
            options={lookups.terms.values.map(term => ({value:term._id, label:`${term.season.charAt(0)}${term.season.slice(1).toLowerCase()} ${term.academicYear}`}))} />
          </div>
        </section>

        <div className="co-create-publication"><label><input name="isPublished" type="checkbox" aria-describedby="co-create-publication-help" checked={isPublished} onChange={(event) => setIsPublished(event.target.checked)} /> Published on creation</label><p id="co-create-publication-help">Leave unchecked to create an unpublished offering for review. Check to publish on creation, subject to existing server validation.</p></div>
        <EligibleGroupsFields groups={groups} setGroups={setGroups} error={error} />
        <section aria-label="Teaching slots" className="space-y-3">
          <h2 className="text-xl font-semibold">Teaching slots</h2>
          {slots.map((slot, index) => <fieldset key={slot.key} className="co-create-slot space-y-4 rounded-lg border border-border bg-card p-4">
            <legend className="px-2 text-sm font-semibold">Slot {index + 1}</legend><div className="co-create-slot-header"><span>Teaching slot {index + 1}</span><span className={`co-slot-type co-group-${slot.type.toLowerCase()}`}>{slot.type}</span></div>
            <SlotFields slot={slot} prefix={`body.slots.${index}`} error={error} onChange={(field, value) =>
              setSlots((items) => items.map((item) => item.key === slot.key ? { ...item, [field]: value } : item))}
              instructorControl={<OfferingLookupSelect {...lookupProps('instructors')} label="Instructors" field={`body.slots.${index}.instructorIds`} multiple value={slot.instructorIds}
                onChange={value => setSlots(items => items.map(item => item.key === slot.key ? {...item, instructorIds:value} : item))}
                options={lookups.instructors.values.map(instructor => ({value:instructor._id, label:instructor.fullName}))} />} />
            <p className="text-sm text-muted-foreground">Assigned-student count starts at 0 on the server. Remaining capacity is calculated after creation.</p>
            <Button type="button" variant="outline" disabled={slots.length <= 1} onClick={() => setSlots((items) => items.filter((item) => item.key !== slot.key))}><Trash2 className="size-4" aria-hidden="true" />Remove unsaved slot {index + 1}</Button>
          </fieldset>)}
          <Button type="button" variant="outline" onClick={() => setSlots((items) => [...items, newSlot()])}><Plus className="size-4" aria-hidden="true" />Add lecture/tutorial/lab slot</Button>
        </section>
        <Button className="co-primary-action co-create-submit" type="submit" disabled={!selectionReady}>{pending ? <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Save className="size-4" aria-hidden="true" />}{pending ? 'Creating…' : 'Create offering'}</Button>
      </fieldset>
    </form>
    {pending && <p role="status">Creating course offering…</p>}
    <OfferingError error={error} />

  </section>;
}
