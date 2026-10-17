import { OfferingLookupSelect } from './OfferingLookupSelect';
import { useOfferingLookups } from './useOfferingLookups';
import { DAYS } from './offeringPresentation';
import { LoaderCircle, Pencil, Save } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { updateOffering, updateSlot } from '@/api/courseOfferingsApi';
import { EligibleGroupsFields, OfferingError, OfferingField, SlotFields } from './CourseOfferingFields';
import { offeringChanges, slotChanges } from './offeringFormValues';

export function OfferingUpdateForm({ offering, busy = false, onUpdated, onBusyChange, csrfToken, onUnauthorized }) {
  const lookups = useOfferingLookups({ instructorsOnly: true });
  const [groups, setGroups] = useState(() => offering.eligibleGroups.map((value) => ({ ...value, key: crypto.randomUUID() })));
  const [published, setPublished] = useState(offering.isPublished);
  const [selectedId, setSelectedId] = useState(offering.slots[0]?._id ?? '');
  const [slot, setSlot] = useState(() => offering.slots[0] ? { ...offering.slots[0], instructorIds: [...offering.slots[0].instructorIds] } : null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);
  const [confirmUnpublish, setConfirmUnpublish] = useState(false);
  const request = useRef(null);
  useEffect(() => () => request.current?.abort(), []);
  const authoritativeSlot = offering.slots.find((value) => value._id === selectedId);
  function selectSlot(value) {
    setSelectedId(value);
    const selected = offering.slots.find((item) => item._id === value);
    setSlot(selected ? { ...selected, instructorIds: [...selected.instructorIds] } : null);
    setError(null);
  }
  async function save(event, kind) {
    event.preventDefault();
    if (request.current || busy) return;
    const controller = new AbortController(); request.current = controller;
    setConfirmUnpublish(false); setPending(true); onBusyChange(true); setError(null);
    try {
      if (kind === 'slot' && !instructorsValid) throw { message: 'Select valid instructors from the loaded list before saving.' };
      const options = { csrfToken, signal: controller.signal };
      const changes = kind === 'offering' ? offeringChanges(offering, groups, published) : slotChanges(authoritativeSlot, slot);
      if (!Object.keys(changes).length) throw { message: 'Change a permitted field before saving.' };
      const response = kind === 'offering'
        ? await updateOffering(offering._id, offering.academicTermId, changes, options)
        : await updateSlot(offering._id, selectedId, offering.academicTermId, changes, options);
      if (!controller.signal.aborted) { onBusyChange(false); onUpdated(response.data); }
    } catch (failure) {
      if (!controller.signal.aborted) {
        setError(failure);
        if (failure.status === 401) { onBusyChange(false); onUnauthorized?.(failure); }
      }
    } finally {
      request.current = null;
      if (!controller.signal.aborted) { setPending(false); onBusyChange(false); }
    }
  }
  const instructorsValid = slot && lookups.instructors.status === 'success' && slot.instructorIds.length > 0 && slot.instructorIds.every(id => lookups.instructors.values.some(instructor => instructor._id === id));
  return <section className="space-y-5 rounded-lg border border-border bg-card p-4 sm:p-6" aria-label="Update offering and slots" aria-busy={pending}>
    <h2 className="flex items-center gap-2 text-xl font-semibold"><Pencil className="size-5 text-muted-foreground" aria-hidden="true" />Edit course offering</h2>
    <p className="text-sm text-muted-foreground">Save eligibility and publication settings separately from teaching-slot changes. Assigned counts and remaining capacity come from the server.</p>

    <OfferingError error={error} />
    <form onSubmit={(event) => {
      if (busy || pending) { event.preventDefault(); return; }
      if (offering.isPublished && !published) { event.preventDefault(); setConfirmUnpublish(true); }
      else save(event, 'offering');
    }}>
      <fieldset disabled={pending || busy || confirmUnpublish} className="space-y-4 rounded-lg border border-border p-4">
        <legend className="px-2 font-semibold">Offering information</legend>
        <OfferingField label="Published" field="body.isPublished" error={error}>{(props) =>
          <input {...props} className="mt-1 block" type="checkbox" checked={published} onChange={(event) => setPublished(event.target.checked)} />}</OfferingField>
        <EligibleGroupsFields groups={groups} setGroups={setGroups} error={error} />
        <Button type="submit"><Save className="size-4" aria-hidden="true" />Save offering changes</Button>
      </fieldset>
      {confirmUnpublish && <section role="alert" aria-label="Confirm unpublishing" className="mt-3 space-y-3 rounded border border-border p-3">
        <p>Unpublish this offering? Any referencing schedule or published template will block this change.</p>
        <div className="flex gap-3">
          <Button type="button" variant="destructive" disabled={pending || busy} onClick={(event) => save(event, 'offering')}>Confirm unpublishing</Button>
          <Button type="button" variant="outline" disabled={pending || busy} onClick={() => setConfirmUnpublish(false)}>Keep editing</Button>
        </div>
      </section>}
    </form>
    {slot ? <form onSubmit={(event) => save(event, 'slot')}>
      <fieldset disabled={pending || busy} className="space-y-4 rounded-lg border border-border p-4">
        <legend className="px-2 font-semibold">Teaching slot</legend>
        <OfferingField label="Select existing slot" field="selectedSlot">{(props) =>
          <select {...props} value={selectedId} onChange={(event) => selectSlot(event.target.value)}>{offering.slots.map((value) => <option key={value._id} value={value._id}>{value.type} · Group {value.groupNumber} · {DAYS[value.day - 1]} {value.startTime}–{value.endTime} · {value.room}</option>)}</select>}</OfferingField>
        <SlotFields slot={slot} error={error} minimumCapacity={authoritativeSlot.assignedStudentCount} onChange={(field, value) => setSlot(previous => ({ ...previous, [field]: value }))}
          instructorControl={<OfferingLookupSelect label="Instructors" field="body.instructorIds" multiple
            value={slot.instructorIds} onChange={instructorIds => setSlot(previous => ({ ...previous, instructorIds }))}
            options={lookups.instructors.values.map(instructor => ({ value: instructor._id, label: instructor.fullName }))}
            status={lookups.instructors.status} failure={lookups.instructors.error} retry={lookups.retry} error={error} />} />
        <p>Current assigned students: {authoritativeSlot.assignedStudentCount} · Current remaining capacity: {authoritativeSlot.remainingCapacity}</p>
        <Button type="submit" disabled={!instructorsValid}><Save className="size-4" aria-hidden="true" />Save slot changes</Button>
      </fieldset>
    </form> : <p>No existing slots to update.</p>}
    {pending && <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />Saving…</p>}
  </section>;
}
