import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { createOfferingDemo } from '@/features/course-offerings/createOfferingDemoApi';

const newSlot = () => ({ key: crypto.randomUUID(), type: 'LECTURE', groupNumber: 1,
  instructorIds: '', day: 1, startTime: '09:00', endTime: '11:00', room: '', maximumCapacity: 30 });
const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const inputClass = 'mt-1 w-full rounded border border-input bg-background p-2';

export function CreateCourseOfferingPage() {
  const [courseId, setCourseId] = useState('');
  const [termId, setTermId] = useState('');
  const [groups, setGroups] = useState([{ key: crypto.randomUUID(), major: '', semester: 1 }]);
  const [slots, setSlots] = useState([newSlot()]);
  const [isPublished, setIsPublished] = useState(false);
  const [csrfToken, setCsrfToken] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);
  const request = useRef(null);
  useEffect(() => () => request.current?.abort(), []);

  const updateSlot = (key, field, value) => setSlots((items) => items.map((item) => item.key === key ? { ...item, [field]: value } : item));
  async function submit(event) {
    event.preventDefault();
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setPending(true); setError(null); setResult(null);
    try {
      const response = await createOfferingDemo({
        courseId: courseId.trim(), termId: termId.trim(), isPublished,
        eligibleGroups: groups.map(({ major, semester }) => ({ major: major.trim(), semester: Number(semester) })),
        slots: slots.map((slot) => ({
          type: slot.type, startTime: slot.startTime, endTime: slot.endTime, room: slot.room,
          instructorIds: slot.instructorIds.split(',').map((value) => value.trim()).filter(Boolean),
          groupNumber: Number(slot.groupNumber), day: Number(slot.day), maximumCapacity: Number(slot.maximumCapacity),
        })),
      }, { csrfToken, signal: controller.signal });
      if (!controller.signal.aborted) setResult(response.data);
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure);
    } finally {
      if (!controller.signal.aborted) setPending(false);
      request.current = null;
    }
  }

  return <main className="mx-auto max-w-5xl p-6 text-foreground">
    <Link to="/" className="underline">Return home</Link>
    <h1 className="my-4 text-2xl font-semibold">Create course offering — Requirement 22 demo</h1>
    <p className="mb-4">Enter existing database IDs. Slots use Monday=1 and local Africa/Cairo times. Curriculum meetings are entered manually.</p>
    <p className="mb-4" role="note">The server requires the team’s shared authentication, Administrator authorization and CSRF integration. Without it, submission returns an integration error.</p>
    <form onSubmit={submit}>
      <fieldset disabled={pending} className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <label>Catalogue Course ID<input required pattern="[a-fA-F0-9]{24}" className={inputClass} value={courseId} onChange={(e) => setCourseId(e.target.value)} /></label>
          <label>Academic Term ID<input required pattern="[a-fA-F0-9]{24}" className={inputClass} value={termId} onChange={(e) => setTermId(e.target.value)} /></label>
        </div>
        <label className="block">Existing session CSRF token (temporary integration input)<input className={inputClass} value={csrfToken} onChange={(e) => setCsrfToken(e.target.value)} autoComplete="off" /></label>
        <label className="flex gap-2"><input type="checkbox" checked={isPublished} onChange={(e) => setIsPublished(e.target.checked)} /> Published on creation</label>
        <section aria-labelledby="groups-heading">
          <h2 id="groups-heading" className="mb-2 text-xl">Eligible major/semester groups</h2>
          {groups.map((group, index) => <div key={group.key} className="mb-3 grid items-end gap-3 sm:grid-cols-3">
            <label>Major {index + 1}<input required className={inputClass} value={group.major} onChange={(e) => setGroups((items) => items.map((item) => item.key === group.key ? { ...item, major: e.target.value } : item))} /></label>
            <label>Semester<input required type="number" min="1" step="1" className={inputClass} value={group.semester} onChange={(e) => setGroups((items) => items.map((item) => item.key === group.key ? { ...item, semester: e.target.value } : item))} /></label>
            <Button type="button" variant="outline" disabled={groups.length === 1} onClick={() => setGroups((items) => items.filter((item) => item.key !== group.key))}>Remove eligible group</Button>
          </div>)}
          <Button type="button" variant="outline" onClick={() => setGroups((items) => [...items, { key: crypto.randomUUID(), major: '', semester: 1 }])}>Add eligible group</Button>
        </section>
        <section aria-labelledby="slots-heading">
          <h2 id="slots-heading" className="mb-2 text-xl">Teaching slots</h2>
          {slots.map((slot, index) => <fieldset key={slot.key} className="mb-4 rounded border border-border p-4">
            <legend>Slot {index + 1}</legend>
            <div className="grid gap-3 sm:grid-cols-3">
              <label>Type<select className={inputClass} value={slot.type} onChange={(e) => updateSlot(slot.key, 'type', e.target.value)}>{['LECTURE', 'TUTORIAL', 'LAB'].map((type) => <option key={type}>{type}</option>)}</select></label>
              <label>Group number<input required type="number" min="1" step="1" className={inputClass} value={slot.groupNumber} onChange={(e) => updateSlot(slot.key, 'groupNumber', e.target.value)} /></label>
              <label>Day<select className={inputClass} value={slot.day} onChange={(e) => updateSlot(slot.key, 'day', e.target.value)}>{days.map((day, i) => <option key={day} value={i + 1}>{day}</option>)}</select></label>
              <label>Start time<input required type="time" step="60" className={inputClass} value={slot.startTime} onChange={(e) => updateSlot(slot.key, 'startTime', e.target.value)} /></label>
              <label>End time<input required type="time" step="60" className={inputClass} value={slot.endTime} onChange={(e) => updateSlot(slot.key, 'endTime', e.target.value)} /></label>
              <label>Room<input required className={inputClass} value={slot.room} onChange={(e) => updateSlot(slot.key, 'room', e.target.value)} /></label>
              <label className="sm:col-span-2">Instructor IDs (comma-separated)<input required className={inputClass} value={slot.instructorIds} onChange={(e) => updateSlot(slot.key, 'instructorIds', e.target.value)} /></label>
              <label>Maximum capacity<input required type="number" min="0" step="1" className={inputClass} value={slot.maximumCapacity} onChange={(e) => updateSlot(slot.key, 'maximumCapacity', e.target.value)} /></label>
            </div>
            <p className="my-3">Assigned students: 0. Remaining capacity on creation: {slot.maximumCapacity || 0}.</p>
            <Button type="button" variant="outline" disabled={slots.length === 1} onClick={() => setSlots((items) => items.filter((item) => item.key !== slot.key))}>Remove slot {index + 1}</Button>
          </fieldset>)}
          <Button type="button" variant="outline" onClick={() => setSlots((items) => [...items, newSlot()])}>Add lecture/tutorial/lab slot</Button>
        </section>
        <Button type="submit">{pending ? 'Creating…' : 'Create offering'}</Button>
      </fieldset>
    </form>
    {error && <section role="alert" className="mt-4 rounded border border-destructive p-4">
      <p>{error.message} {error.code && `(${error.code})`}</p>
      {error.details?.map((detail, index) => <p key={index}>{detail.field}: {detail.message}</p>)}
    </section>}
    {result && <section role="status" className="mt-4 rounded border border-border p-4"><h2>Offering created</h2><p>ID: {result._id}</p><pre className="overflow-auto text-sm">{JSON.stringify(result, null, 2)}</pre></section>}
  </main>;
}
