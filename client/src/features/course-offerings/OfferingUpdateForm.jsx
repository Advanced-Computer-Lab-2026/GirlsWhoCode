import { useEffect, useRef, useState } from 'react';
import { updateOfferingDemo, updateSlotDemo } from './updateOfferingsDemoApi';

export function OfferingUpdateForm({ offering, onUpdated, onBusyChange, csrfToken, setCsrfToken }) {
  const [groups, setGroups] = useState(() => offering.eligibleGroups.map((value) => ({ ...value, key: crypto.randomUUID() })));
  const [published, setPublished] = useState(offering.isPublished);
  const [selectedId, setSelectedId] = useState(offering.slots[0]?._id ?? '');
  const [slot, setSlot] = useState(() => offering.slots[0] ? { ...offering.slots[0], instructorIds: offering.slots[0].instructorIds.join(', ') } : null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);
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
    if (request.current) return;
    const controller = new AbortController(); request.current = controller;
    setPending(true); onBusyChange(true); setError(null);
    try {
      let response;
      const options = { csrfToken, signal: controller.signal };
      if (kind === 'offering') {
        const changes = {};
        const eligibleGroups = groups.map(({ major, semester }) => ({ major: major.trim(), semester: Number(semester) }));
        if (JSON.stringify(eligibleGroups) !== JSON.stringify(offering.eligibleGroups)) changes.eligibleGroups = eligibleGroups;
        if (published !== offering.isPublished) changes.isPublished = published;
        if (!Object.keys(changes).length) throw { message: 'Change a permitted field before saving.' };
        response = await updateOfferingDemo(offering._id, offering.academicTermId, changes, options);
      } else {
        const changes = {};
        for (const field of ['type', 'groupNumber', 'day', 'startTime', 'endTime', 'room', 'maximumCapacity', 'instructorIds']) {
          const value = field === 'instructorIds' ? slot[field].split(',').map((id) => id.trim()).filter(Boolean)
            : ['groupNumber', 'day', 'maximumCapacity'].includes(field) ? Number(slot[field]) : slot[field];
          if (JSON.stringify(value) !== JSON.stringify(authoritativeSlot[field])) changes[field] = value;
        }
        if (!Object.keys(changes).length) throw { message: 'Change a permitted slot field before saving.' };
        response = await updateSlotDemo(offering._id, selectedId, offering.academicTermId, changes, options);
      }
      if (!controller.signal.aborted) { onBusyChange(false); onUpdated(response.data); }
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure);
    } finally {
      request.current = null;
      if (!controller.signal.aborted) { setPending(false); onBusyChange(false); }
    }
  }
  return <section className="space-y-4 rounded border p-4" aria-label="Update offering and slots">
    <h3 className="font-semibold">Update offering / slot</h3>
    <p>Course and term IDs remain unchanged. Assigned counts and remaining capacity come from the server.</p>
    <label>Existing session CSRF token (temporary integration input)<input className="block border p-2" autoComplete="off" value={csrfToken} disabled={pending} onChange={(event) => setCsrfToken(event.target.value)} /></label>
    {error && <div role="alert"><p>{error.message} {error.code}</p>{error.details?.map((value, index) => <p key={index}>{value.field}: {value.message}</p>)}</div>}
    <form onSubmit={(event) => save(event, 'offering')}>
      <fieldset disabled={pending} className="space-y-3">
        <legend>Offering information</legend>
        <label><input type="checkbox" checked={published} onChange={(event) => setPublished(event.target.checked)} /> Published</label>
        {groups.map((group, index) => <div key={group.key} className="flex flex-wrap gap-2">
          <label>Major {index + 1}<input className="block border p-2" required value={group.major} onChange={(event) => setGroups((values) => values.map((item) => item.key === group.key ? { ...item, major: event.target.value } : item))} /></label>
          <label>Semester<input className="block border p-2" required type="number" min="1" step="1" value={group.semester} onChange={(event) => setGroups((values) => values.map((item) => item.key === group.key ? { ...item, semester: event.target.value } : item))} /></label>
          <button type="button" disabled={groups.length <= 1} onClick={() => setGroups((values) => values.filter((item) => item.key !== group.key))}>Remove eligible group</button>
        </div>)}
        <button type="button" onClick={() => setGroups((values) => [...values, { key: crypto.randomUUID(), major: '', semester: 1 }])}>Add eligible group</button>
        <button className="ml-4 underline" type="submit">Save offering changes</button>
      </fieldset>
    </form>
    {slot && <form onSubmit={(event) => save(event, 'slot')}>
      <fieldset disabled={pending} className="space-y-3">
        <legend>Existing slot</legend>
        <label>Select slot<select className="block border p-2" value={selectedId} onChange={(event) => selectSlot(event.target.value)}>{offering.slots.map((value) => <option key={value._id} value={value._id}>{value.type} {value.groupNumber} — {value._id}</option>)}</select></label>
        <label>Type<select className="block border p-2" value={slot.type} onChange={(event) => setSlot({ ...slot, type: event.target.value })}>{['LECTURE', 'TUTORIAL', 'LAB'].map((value) => <option key={value}>{value}</option>)}</select></label>
        {['groupNumber', 'day', 'startTime', 'endTime', 'room', 'maximumCapacity', 'instructorIds'].map((field) => <label key={field} className="block">{field}<input className="block border p-2" required
          type={['groupNumber', 'day', 'maximumCapacity'].includes(field) ? 'number' : ['startTime', 'endTime'].includes(field) ? 'time' : 'text'}
          min={field === 'maximumCapacity' ? authoritativeSlot.assignedStudentCount : 1} max={field === 'day' ? 7 : undefined} step={1}
          value={slot[field]} onChange={(event) => setSlot({ ...slot, [field]: event.target.value })} /></label>)}
        <p>Current assigned students: {authoritativeSlot.assignedStudentCount} · Current remaining capacity: {authoritativeSlot.remainingCapacity}</p>
        <button className="underline" type="submit">Save slot changes</button>
      </fieldset>
    </form>}
    {pending && <p role="status">Saving…</p>}
  </section>;
}
