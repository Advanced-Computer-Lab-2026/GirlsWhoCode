import { useEffect, useState } from 'react';
import { Button } from '../../components/ui/button.jsx';
import { weekdayLabel } from '../../lib/weekdays.js';
import {
  createSlotChangeRequest,
  getMySlotChangeRequests,
  withdrawSlotChangeRequest,
} from '../../api/slotChangeRequests.js';

function errorMessage(error, fallback) {
  return error.response?.data?.error?.message ?? fallback;
}

function formatSlot(slot) {
  if (slot.groupNumber == null) return `Slot ${slot.id}`;
  const day = weekdayLabel(slot.day);
  return `Group ${slot.groupNumber} · ${day} ${slot.startTime}–${slot.endTime}`;
}

export function SlotChangeRequestsPanel({ termId, schedule, advisingDeadline }) {
  const [slotId, setSlotId] = useState('');
  const [preferenceNote, setPreferenceNote] = useState('');
  const [history, setHistory] = useState({ status: 'loading', requests: [] });
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    getMySlotChangeRequests(termId, controller.signal)
      .then((requests) => {
        if (!controller.signal.aborted) setHistory({ status: 'success', requests });
      })
      .catch((failure) => {
        if (!controller.signal.aborted) {
          setHistory({ status: 'error', requests: [], error: errorMessage(failure, 'Unable to load slot-change requests.') });
        }
      });
    return () => controller.abort();
  }, [termId, reload]);

  const slots = schedule?.courses.flatMap((course) =>
    course.slots.map((slot) => ({ ...slot, courseCode: course.courseCode, courseOfferingId: course.courseOfferingId })),
  ) ?? [];
  const selectedSlot = slots.find((slot) => slot.slotId === slotId);
  const cairoToday = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date());
  const canSubmit = schedule?.state === 'READY_FOR_STUDENT_REVIEW' &&
    advisingDeadline && cairoToday <= advisingDeadline.slice(0, 10) && slots.length > 0;

  async function runAction(action, successMessage) {
    setBusy(true);
    setMessage('');
    setError('');
    try {
      await action();
      setMessage(successMessage);
    } catch (failure) {
      setError(errorMessage(failure, 'Unable to update the slot-change request.'));
    } finally {
      setHistory({ status: 'loading', requests: [] });
      setReload((current) => current + 1);
      setBusy(false);
    }
  }

  function submit(event) {
    event.preventDefault();
    if (!canSubmit || !selectedSlot || busy) return;
    void runAction(async () => {
      await createSlotChangeRequest({
        termId,
        courseOfferingId: selectedSlot.courseOfferingId,
        currentSlotId: selectedSlot.slotId,
        preferenceNote,
      });
      setSlotId('');
      setPreferenceNote('');
    }, 'Slot-change request submitted.');
  }

  function withdraw(requestId) {
    if (busy || !window.confirm('Withdraw this slot-change request?')) return;
    void runAction(() => withdrawSlotChangeRequest(requestId), 'Slot-change request withdrawn.');
  }

  return (
    <section className="space-y-4 border-t border-border pt-6 print:hidden" aria-labelledby="slot-change-title">
      <h2 id="slot-change-title" className="text-xl font-semibold">Slot-change requests</h2>
      {canSubmit && (
        <form onSubmit={submit} className="space-y-3">
          <label className="grid gap-1 text-sm">
            Assigned slot
          <select required disabled={busy} value={slotId} onChange={(event) => setSlotId(event.target.value)}
              className="rounded-md border border-input bg-background p-2">
              <option value="">Choose a lecture, tutorial, or lab</option>
              {slots.map((slot) => (
                <option key={slot.slotId} value={slot.slotId}>
                  {slot.courseCode} · {slot.type.toLowerCase()} · Group {slot.groupNumber}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-sm">
            Preference note (optional)
            <textarea disabled={busy} value={preferenceNote} onChange={(event) => setPreferenceNote(event.target.value)}
              placeholder="For example, a preferred group or day"
              className="rounded-md border border-input bg-background p-2" />
          </label>
          <Button type="submit" disabled={busy || !selectedSlot}>Request slot change</Button>
        </form>
      )}
      {message && <p role="status">{message}</p>}
      {error && <p role="alert" className="text-destructive">{error}</p>}
      {history.status === 'loading' && <p role="status">Loading requests…</p>}
      {history.status === 'error' && (
        <div className="space-y-2">
          <p role="alert" className="text-destructive">{history.error}</p>
          <Button type="button" variant="outline" onClick={() => {
            setHistory({ status: 'loading', requests: [] });
            setReload((current) => current + 1);
          }}>Retry</Button>
        </div>
      )}
      {history.status === 'success' && history.requests.length === 0 && <p>No slot-change requests for this term.</p>}
      {history.requests.map((request) => (
        <article key={request.id} className="space-y-2 rounded-lg border border-border bg-card p-4">
          <h3 className="font-semibold">{request.courseCode ?? 'Course unavailable'} · {request.componentType.toLowerCase()}</h3>
          <p className="capitalize">{request.status.toLowerCase()}</p>
          {request.currentSlot && <p>Requested slot: {formatSlot(request.currentSlot)}</p>}
          {request.preferenceNote && <p className="break-words">Preference: {request.preferenceNote}</p>}
          {request.responderName && <p>Responded by {request.responderName}</p>}
          {request.responseNote && <p className="break-words">Response: {request.responseNote}</p>}
          {request.status === 'APPROVED' && request.replacementSlot && (
            <p>Approved replacement: {formatSlot(request.replacementSlot)}</p>
          )}
          {request.status === 'PENDING' && (
            <Button type="button" variant="outline" disabled={busy} onClick={() => withdraw(request.id)}>
              Withdraw request
            </Button>
          )}
        </article>
      ))}
    </section>
  );
}
