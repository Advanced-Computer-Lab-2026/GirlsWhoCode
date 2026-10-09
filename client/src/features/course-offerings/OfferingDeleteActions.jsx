import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { OfferingError, OfferingField } from './CourseOfferingFields';
import { createOfferingDeletionRequest, deleteOfferingResource } from './offeringDeletion';

export function OfferingDeleteActions({ offering, csrfToken, busy, onBusyChange, onDeleted, onUnauthorized }) {
  const [slotId, setSlotId] = useState(offering.slots[0]?._id ?? '');
  const [confirmation, setConfirmation] = useState(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);
  const request = useRef(null);
  if (request.current === null) request.current = createOfferingDeletionRequest();
  const offeringButton = useRef(null);
  const slotButton = useRef(null);
  const cancelButton = useRef(null);
  const previousConfirmation = useRef(null);
  useEffect(() => () => request.current.cancel(), []);
  useEffect(() => {
    if (confirmation) {
      previousConfirmation.current = confirmation;
      if (!pending && !busy) cancelButton.current?.focus();
    } else if (previousConfirmation.current) {
      (previousConfirmation.current === 'offering' ? offeringButton : slotButton).current?.focus();
      previousConfirmation.current = null;
    }
  }, [confirmation, pending, busy]);
  const selectedSlot = offering.slots.find((slot) => slot._id === slotId);
  function cancel() {
    setConfirmation(null);
  }
  async function remove() {
    if (busy || !confirmation) return;
    await request.current.run((signal) => deleteOfferingResource(offering, confirmation === 'slot' ? slotId : undefined,
      { csrfToken, signal }, (result) => {
        setConfirmation(null); onBusyChange(false); onDeleted(result);
      }), {
      start: () => { setPending(true); setError(null); onBusyChange(true); },
      failure: (failure) => {
        setError(failure);
        if (failure.status === 401) { onBusyChange(false); onUnauthorized?.(failure); }
      },
      finish: () => { setPending(false); onBusyChange(false); },
    });
  }
  return <section aria-label="Delete offering or slot" aria-busy={pending} className="space-y-3 rounded border border-border p-4">
    <h2 className="text-xl font-semibold">Delete offering / slot</h2>
    <p className="text-sm text-muted-foreground">Deletion is permanent. Assigned students and protected references block deletion. The final teaching slot must remain.</p>
    <OfferingError error={error} />
    <Button ref={offeringButton} type="button" variant="destructive" disabled={busy || pending || !!confirmation}
      onClick={() => { setError(null); setConfirmation('offering'); }}>Delete Offering</Button>
    <OfferingField label="Select slot to delete" field="deleteSlot">{(props) =>
      <select {...props} disabled={busy || pending || !!confirmation || !offering.slots.length} value={slotId} onChange={(event) => { setSlotId(event.target.value); setError(null); }}>
        {offering.slots.map((slot) => <option key={slot._id} value={slot._id}>{slot.type} group {slot.groupNumber} — {slot._id}</option>)}
      </select>}</OfferingField>
    <Button ref={slotButton} type="button" variant="destructive" disabled={busy || pending || !!confirmation || !selectedSlot}
      onClick={() => { setError(null); setConfirmation('slot'); }}>Delete Slot</Button>
    {confirmation && <OfferingDeletionConfirmation offering={offering} slot={confirmation === 'slot' ? selectedSlot : undefined}
      pending={pending || busy} onConfirm={remove} onCancel={cancel} cancelButton={cancelButton} />}
    {pending && <p role="status">Deleting…</p>}
  </section>;
}

export function OfferingDeletionConfirmation({ offering, slot, pending, onConfirm, onCancel, cancelButton }) {
  return <section role="alertdialog" aria-modal="false" aria-labelledby="delete-confirm-title" aria-describedby="delete-confirm-description" className="space-y-3 rounded border border-destructive p-4"
    onKeyDown={(event) => { if (event.key === 'Escape' && !pending) onCancel(); }}>
    <h3 id="delete-confirm-title" className="font-semibold">Confirm {slot ? 'one slot' : 'entire offering'} deletion</h3>
    <p id="delete-confirm-description">{slot
      ? `Permanently delete only ${slot.type} group ${slot.groupNumber}, slot ${slot._id}? The offering and other slots will remain.`
      : `Permanently delete the entire offering ${offering.course?.courseCode ?? offering.courseId} (${offering._id}) and all its teaching slots?`}</p>
    <div className="flex gap-3">
      <Button type="button" variant="destructive" disabled={pending} onClick={onConfirm}>Confirm deletion</Button>
      <Button ref={cancelButton} type="button" variant="outline" disabled={pending} onClick={onCancel}>Cancel deletion</Button>
    </div>
  </section>;
}
