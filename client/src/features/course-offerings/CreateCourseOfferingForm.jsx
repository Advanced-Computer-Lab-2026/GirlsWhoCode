import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { createOffering } from '@/api/courseOfferingsApi';
import { EligibleGroupsFields, OfferingError, OfferingField, SlotFields } from './CourseOfferingFields';
import { CourseOfferingDetails } from './CourseOfferingDetails';
import { LINK_CLASS } from './offeringPresentation';
import { toEligibleGroups, toSlotInput } from './offeringFormValues';

const newSlot = () => ({ key: crypto.randomUUID(), type: 'LECTURE', groupNumber: 1,
  instructorIds: '', day: 1, startTime: '09:00', endTime: '11:00', room: '', maximumCapacity: 30 });

export function CreateCourseOfferingForm() {
  const [courseId, setCourseId] = useState('');
  const [termId, setTermId] = useState('');
  const [groups, setGroups] = useState(() => [{ key: crypto.randomUUID(), major: '', semester: 1 }]);
  const [slots, setSlots] = useState(() => [newSlot()]);
  const [isPublished, setIsPublished] = useState(false);
  const [csrfToken, setCsrfToken] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);
  const request = useRef(null);
  useEffect(() => () => request.current?.abort(), []);
  async function submit(event) {
    event.preventDefault();
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setPending(true); setError(null); setResult(null);
    try {
      const response = await createOffering({
        courseId: courseId.trim(), termId: termId.trim(), isPublished,
        eligibleGroups: toEligibleGroups(groups), slots: slots.map(toSlotInput),
      }, { csrfToken, signal: controller.signal });
      if (!controller.signal.aborted) setResult(response.data);
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure);
    } finally {
      if (!controller.signal.aborted) setPending(false);
      request.current = null;
    }
  }
  return <section className="space-y-4" aria-label="Create course offering">
    <form onSubmit={submit} aria-busy={pending}>
      <fieldset disabled={pending} className="space-y-6">
        <legend className="sr-only">New course offering</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <OfferingField label="Catalogue Course ID" field="body.courseId" error={error}>{(props) =>
            <input {...props} required pattern="[a-fA-F0-9]{24}" value={courseId} onChange={(event) => setCourseId(event.target.value)} />}</OfferingField>
          <OfferingField label="Academic Term ID" field="body.termId" error={error}>{(props) =>
            <input {...props} required pattern="[a-fA-F0-9]{24}" value={termId} onChange={(event) => setTermId(event.target.value)} />}</OfferingField>
        </div>
        <details className="rounded border border-border p-3">
          <summary className="cursor-pointer">Temporary session integration</summary>
          <p className="my-2 text-sm text-muted-foreground">The shared session client is not available on this branch. Submission remains protected by the server.</p>
          <OfferingField label="Existing session CSRF token" field="csrfToken">{(props) =>
            <input {...props} type="password" value={csrfToken} onChange={(event) => setCsrfToken(event.target.value)} autoComplete="off" />}</OfferingField>
        </details>
        <label className="flex items-center gap-2"><input name="isPublished" type="checkbox" checked={isPublished} onChange={(event) => setIsPublished(event.target.checked)} /> Published on creation</label>
        <EligibleGroupsFields groups={groups} setGroups={setGroups} error={error} />
        <section aria-label="Teaching slots" className="space-y-3">
          <h2 className="text-xl font-semibold">Teaching slots</h2>
          {slots.map((slot, index) => <fieldset key={slot.key} className="space-y-3 rounded border border-border p-4">
            <legend>Slot {index + 1}</legend>
            <SlotFields slot={slot} prefix={`body.slots.${index}`} error={error} onChange={(field, value) =>
              setSlots((items) => items.map((item) => item.key === slot.key ? { ...item, [field]: value } : item))} />
            <p className="text-sm text-muted-foreground">Assigned-student count starts at 0 on the server. Remaining capacity is calculated after creation.</p>
            <Button type="button" variant="outline" disabled={slots.length <= 1} onClick={() => setSlots((items) => items.filter((item) => item.key !== slot.key))}>Remove unsaved slot {index + 1}</Button>
          </fieldset>)}
          <Button type="button" variant="outline" onClick={() => setSlots((items) => [...items, newSlot()])}>Add lecture/tutorial/lab slot</Button>
        </section>
        <Button type="submit">{pending ? 'Creating…' : 'Create offering'}</Button>
      </fieldset>
    </form>
    {pending && <p role="status">Creating course offering…</p>}
    <OfferingError error={error} />
    {result && <section className="space-y-3">
      <p role="status">Course offering created successfully.</p>
      <CourseOfferingDetails offering={result} />
      <Link className={LINK_CLASS} to={`/admin/course-offerings/view?${new URLSearchParams({ termId: result.academicTermId, offeringId: result._id })}`}>View this offering in its academic term</Link>
    </section>}
  </section>;
}
