import { OfferingUpdateForm } from '../features/course-offerings/OfferingUpdateForm';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { listOfferingsDemo, getOfferingDemo } from '../features/course-offerings/viewOfferingsDemoApi';

export function CourseOfferingsPage() {
  const [termInput, setTermInput] = useState('');
  const [termId, setTermId] = useState('');
  const [result, setResult] = useState(null);
  const [detail, setDetail] = useState(null);
  const [csrfToken, setCsrfToken] = useState('');
  const [mutating, setMutating] = useState(false);
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const request = useRef(null);
  useEffect(() => () => request.current?.abort(), []);

  async function load(operation, accept) {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoading(true); setError(null);
    try {
      const value = await operation(controller.signal);
      if (!controller.signal.aborted) accept(value);
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }
  function list(selectedTerm, page = 1) {
    return load((signal) => listOfferingsDemo({ termId: selectedTerm, page }, { signal }), (value) => {
      setTermId(selectedTerm); setResult(value); setDetail(null);
    });
  }
  function submit(event) {
    event.preventDefault();
    if (mutating || loading) return;
    setResult(null); setDetail(null); setSuccess('');
    list(termInput.trim());
  }
  const term = detail?.academicTerm ?? result?.data[0]?.academicTerm;
  return (
    <main className="mx-auto max-w-6xl space-y-6 p-8">
      <h1 className="text-2xl font-semibold">View course offerings</h1>
      <Link className="underline" to="/admin/course-offerings">Create a course offering</Link>
      <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
        <label>Academic term ID<input className="block rounded border p-2" required value={termInput} onChange={(event) => setTermInput(event.target.value)} /></label>
        <button className="rounded border px-4 py-2" disabled={loading || mutating}>View offerings</button>
      </form>
      {success && <p role="status">{success}</p>}
      {loading && <p role="status">Loading…</p>}
      {error && <div role="alert"><p>{error.status ? `${error.status}: ` : ''}{error.message ?? 'Could not load offerings.'}</p>
        {error.details?.map((item, index) => <p key={index}>{item.field}: {item.message}</p>)}
      </div>}
      {term && <p>Academic year: {term.academicYear} · Term: {term.season}</p>}
      {!detail && result && <section aria-label="Offering list">
        {result.data.length === 0 && <p>No offerings on this page for the selected term.</p>}
        <ul className="space-y-3">{result.data.map((offering) => <li key={offering._id} className="rounded border p-3">
          <p>{offering.course?.courseCode ?? offering.courseId} — {offering.course?.name ?? 'Course reference unavailable'}</p>
          <p>{offering.isPublished ? 'Published' : 'Unpublished'}</p>
          <button className="underline" disabled={loading || mutating} onClick={() => load(
            (signal) => getOfferingDemo(offering._id, termId, { signal }), (value) => setDetail(value.data),
          )}>View full details</button>
        </li>)}</ul>
        <p>Page {result.meta.page} · {result.meta.total} offerings · {result.meta.totalPages} pages</p>
        <button className="mr-4 underline" disabled={loading || result.meta.page <= 1} onClick={() => list(termId, result.meta.page - 1)}>Previous</button>
        <button className="underline" disabled={loading || result.meta.page >= result.meta.totalPages} onClick={() => list(termId, result.meta.page + 1)}>Next</button>
      </section>}
      {detail && <section aria-label="Offering details" className="space-y-4">
        <button className="underline" disabled={mutating} onClick={() => setDetail(null)}>Return to offering list</button>
        <h2 className="text-xl font-semibold">{detail.course?.courseCode ?? detail.courseId} — {detail.course?.name ?? 'Course reference unavailable'}</h2>
        <p>Offering ID: {detail._id}</p><p>Course ID: {detail.courseId} · Academic term ID: {detail.academicTermId}</p>
        <p>Publication status: {detail.isPublished ? 'Published' : 'Unpublished'}</p>
        <OfferingUpdateForm key={`${detail._id}:${detail.updatedAt}`} offering={detail} csrfToken={csrfToken} setCsrfToken={setCsrfToken} onBusyChange={setMutating} onUpdated={(updated) => {
          setDetail(updated); setSuccess('Offering updated successfully.');
          setResult((previous) => previous ? { ...previous, data: previous.data.map((value) => value._id === updated._id ? updated : value) } : previous);
        }} />
        <h3 className="font-semibold">Eligible major/semester groups</h3>
        <ul>{detail.eligibleGroups.map((group, index) => <li key={index}>{group.major} · Semester {group.semester}</li>)}</ul>
        <h3 className="font-semibold">All lecture, tutorial and lab slots</h3>
        <div className="overflow-x-auto"><table className="w-full border-collapse text-left">
          <thead><tr>{['Type / group / ID', 'Instructors', 'Day', 'Start', 'End', 'Room', 'Maximum capacity', 'Assigned students', 'Remaining capacity'].map((heading) => <th key={heading} className="border p-2">{heading}</th>)}</tr></thead>
          <tbody>{detail.slots.map((slot) => <tr key={slot._id}>
            <td className="border p-2">{slot.type} / {slot.groupNumber}<br />{slot._id}</td>
            <td className="border p-2">{slot.instructorIds.map((instructorId, index) => <p key={instructorId}>{slot.instructors[index]?.fullName ?? 'Instructor reference unavailable'} ({instructorId})</p>)}</td>
            {[slot.day, slot.startTime, slot.endTime, slot.room, slot.maximumCapacity, slot.assignedStudentCount, slot.remainingCapacity].map((value, index) => <td key={index} className="border p-2">{value}</td>)}
          </tr>)}</tbody>
        </table></div>
      </section>}
    </main>
  );
}
