import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { updateOffering, updateSlot } from '@/api/courseOfferingsApi';
import { EligibleGroupsFields, OfferingError, OfferingField, SlotFields } from './CourseOfferingFields';
import { offeringChanges, slotChanges } from './offeringFormValues';

export function OfferingUpdateForm({ offering, busy = false, onUpdated, onBusyChange, csrfToken, setCsrfToken, onUnauthorized }) {
  const [groups, setGroups] = useState(() => offering.eligibleGroups.map((value) => ({ ...value, key: crypto.randomUUID() })));
  const [published, setPublished] = useState(offering.isPublished);
  const [selectedId, setSelectedId] = useState(offering.slots[0]?._id ?? '');
  const [slot, setSlot] = useState(() => offering.slots[0] ? { ...offering.slots[0], instructorIds: offering.slots[0].instructorIds.join(', ') } : null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);
  const [confirmUnpublish, setConfirmUnpublish] = useState(false);
  const request = useRef(null);
  useEffect(() => () => request.current?.abort(), []);
  const authoritativeSlot = offering.slots.find((value) => value._id === selectedId);
  function selectSlot(value) {
    setSelectedId(value);
    const selected = offering.slots.find((item) => item._id === value);
    setSlot(selected ? { ...selected, instructorIds: selected.instructorIds.join(', ') } : null);
    setError(null);
  }
  async function save(event, kind) {
    event.preventDefault();
    if (request.current || busy) return;
    const controller = new AbortController(); request.current = controller;
    setConfirmUnpublish(false); setPending(true); onBusyChange(true); setError(null);
    try {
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
  return <section className="space-y-4 rounded border border-border p-4" aria-label="Update offering and slots" aria-busy={pending}>
    <h2 className="text-xl font-semibold">Update offering / slot</h2>
    <p className="text-sm text-muted-foreground">Course, term and slot IDs remain unchanged. Assigned counts and remaining capacity come from the server.</p>
    <details className="rounded border border-border p-3">
      <summary className="cursor-pointer">Temporary session integration</summary>
      <p className="my-2 text-sm text-muted-foreground">The shared session client is not available on this branch. Submission remains protected by the server.</p>
      <OfferingField label="Existing session CSRF token" field="csrfToken">{(props) =>
        <input {...props} type="password" autoComplete="off" value={csrfToken} disabled={pending || busy} onChange={(event) => setCsrfToken(event.target.value)} />}</OfferingField>
    </details>
    <OfferingError error={error} />
    <form onSubmit={(event) => {
      if (busy || pending) { event.preventDefault(); return; }
      if (offering.isPublished && !published) { event.preventDefault(); setConfirmUnpublish(true); }
      else save(event, 'offering');
    }}>
      <fieldset disabled={pending || busy || confirmUnpublish} className="space-y-3">
        <legend className="font-semibold">Offering information</legend>
        <OfferingField label="Published" field="body.isPublished" error={error}>{(props) =>
          <input {...props} className="mt-1 block" type="checkbox" checked={published} onChange={(event) => setPublished(event.target.checked)} />}</OfferingField>
        <EligibleGroupsFields groups={groups} setGroups={setGroups} error={error} />
        <Button type="submit">Save offering changes</Button>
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
      <fieldset disabled={pending || busy} className="space-y-3">
        <legend className="font-semibold">Existing slot</legend>
        <OfferingField label="Select existing slot" field="selectedSlot">{(props) =>
          <select {...props} value={selectedId} onChange={(event) => selectSlot(event.target.value)}>{offering.slots.map((value) => <option key={value._id} value={value._id}>{value.type} {value.groupNumber} — {value._id}</option>)}</select>}</OfferingField>
        <SlotFields slot={slot} error={error} minimumCapacity={authoritativeSlot.assignedStudentCount} onChange={(field, value) => setSlot({ ...slot, [field]: value })} />
        <p>Current assigned students: {authoritativeSlot.assignedStudentCount} · Current remaining capacity: {authoritativeSlot.remainingCapacity}</p>
        <Button type="submit">Save slot changes</Button>
      </fieldset>
    </form> : <p>No existing slots to update.</p>}
    {pending && <p role="status">Saving…</p>}
  </section>;
}
