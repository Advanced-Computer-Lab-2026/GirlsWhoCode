import { OfferingDeleteActions } from '@/features/course-offerings/OfferingDeleteActions';
import { offeringAfterSlotDeletion, listAfterOfferingDeletion } from '@/features/course-offerings/offeringDeletion';
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { getOffering, listOfferings } from '@/api/courseOfferingsApi';
import { OfferingUpdateForm } from '@/features/course-offerings/OfferingUpdateForm';
import { CourseOfferingsList } from '@/features/course-offerings/CourseOfferingsList';
import { CourseOfferingDetails } from '@/features/course-offerings/CourseOfferingDetails';
import { OfferingError, OfferingField } from '@/features/course-offerings/CourseOfferingFields';
import { LINK_CLASS } from '@/features/course-offerings/offeringPresentation';
import { useOfferingRequest } from '@/features/course-offerings/useOfferingRequest';

export function CourseOfferingsPage() {
  const heading = useRef(null);
  const [searchParams] = useSearchParams();
  const initialTerm = searchParams.get('termId') ?? '';
  const initialOffering = searchParams.get('offeringId');
  const [termInput, setTermInput] = useState(initialTerm);
  const [termId, setTermId] = useState('');
  const [result, setResult] = useState(null);
  const [detail, setDetail] = useState(null);
  const [csrfToken, setCsrfToken] = useState('');
  const [mutating, setMutating] = useState(false);
  const [success, setSuccess] = useState('');
  const [mutationError, setMutationError] = useState(null);
  const { pending: loading, error, cancel, run } = useOfferingRequest();
  function clearProtectedData() { setResult(null); setDetail(null); setSuccess(''); setCsrfToken(''); }
  function rejected(failure) { if (failure.status === 401) clearProtectedData(); }
  useEffect(() => {
    if (!initialTerm) return;
    run(async (signal) => {
      const [list, offering] = await Promise.all([
        listOfferings({ termId: initialTerm }, { signal }),
        initialOffering ? getOffering(initialOffering, initialTerm, { signal }) : null,
      ]);
      return { list, offering };
    }, ({ list, offering }) => {
      setTermId(initialTerm); setResult(list); setDetail(offering?.data ?? null);
    }, (failure) => {
      if (failure.status === 401) { setResult(null); setDetail(null); setSuccess(''); setCsrfToken(''); }
    });
    return cancel;
  }, [initialTerm, initialOffering, run, cancel]);
  function list(selectedTerm, page = 1) {
    setSuccess(''); setMutationError(null);
    return run((signal) => listOfferings({ termId: selectedTerm, page }, { signal }), (value) => {
      setTermId(selectedTerm); setResult(value); setDetail(null);
    }, rejected);
  }
  function submit(event) {
    event.preventDefault();
    if (mutating || loading) return;
    setResult(null); setDetail(null);
    list(termInput.trim());
  }
  function select(offeringId) {
    setSuccess(''); setMutationError(null);
    run((signal) => getOffering(offeringId, termId, { signal }), (value) => setDetail(value.data), rejected);
  }
  function deleted({ slotId }) {
    const offeringId = detail._id;
    heading.current?.focus();
    setMutationError(null);
    setSuccess(slotId ? 'Slot deleted successfully.' : 'Offering deleted successfully.');
    if (slotId) {
      // DELETE has succeeded; keep the remaining data visible while refreshing.
      setDetail((previous) => offeringAfterSlotDeletion(previous, slotId));
      setResult((previous) => previous ? { ...previous, data: previous.data.map((value) =>
        value._id === offeringId ? offeringAfterSlotDeletion(value, slotId) : value) } : previous);
      run((signal) => getOffering(offeringId, termId, { signal }), (value) => {
        setDetail(value.data);
        setResult((previous) => previous ? { ...previous, data: previous.data.map((item) => item._id === offeringId ? value.data : item) } : previous);
      }, rejected);
    } else {
      const remaining = listAfterOfferingDeletion(result, offeringId);
      setDetail(null); setResult(remaining);
      run((signal) => listOfferings({ termId, page: remaining?.meta.page ?? 1 }, { signal }), setResult, rejected);
    }
  }
  const term = detail?.academicTerm ?? result?.data[0]?.academicTerm;
  return <main className="mx-auto max-w-6xl space-y-6 p-6 text-foreground" aria-busy={loading || mutating}>
    <nav aria-label="Course Offerings navigation" className="flex flex-wrap gap-4">
      <Link className={LINK_CLASS} to="/">Return home</Link>
      <Button render={<Link to="/admin/course-offerings" />} nativeButton={false}>Create a course offering</Button>
    </nav>
    <h1 ref={heading} tabIndex={-1} className="text-2xl font-semibold focus-visible:outline-2 focus-visible:outline-ring">View course offerings</h1>
    <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
      <OfferingField label="Academic term ID" field="query.termId" error={error}>{(props) =>
        <input {...props} required pattern="[a-fA-F0-9]{24}" value={termInput} disabled={mutating} onChange={(event) => {
          cancel(); setTermInput(event.target.value); setResult(null); setDetail(null); setSuccess(''); setMutationError(null);
        }} />}</OfferingField>
      <Button type="submit" disabled={loading || mutating}>View offerings</Button>
    </form>
    {success && <p role="status">{success}</p>}
    {loading && <p role="status">Loading course offerings…</p>}
    <OfferingError error={error ?? mutationError} />
    {!result && !loading && !error && !mutationError && <p className="text-muted-foreground">Select an academic term to view published and unpublished offerings.</p>}
    {term && !detail && <p>Academic year: {term.academicYear} · Term: {term.season}</p>}
    {!detail && result && <CourseOfferingsList result={result} busy={loading || mutating} onSelect={select} onPage={(page) => list(termId, page)} />}
    {detail && <section className="space-y-4" aria-label="Selected course offering">
      <div className="flex flex-wrap gap-3">
        <Button type="button" variant="outline" disabled={mutating} onClick={() => { cancel(); setDetail(null); setSuccess(''); }}>Return to offering list</Button>
        <Button type="button" variant="outline" disabled={mutating || loading} onClick={() => select(detail._id)}>Reload offering</Button>
      </div>
      <CourseOfferingDetails offering={detail} />
      {!loading && <OfferingUpdateForm key={`${detail._id}:${detail.updatedAt}:${detail.slots.length}`} busy={mutating} offering={detail} csrfToken={csrfToken} setCsrfToken={setCsrfToken} onBusyChange={setMutating} onUnauthorized={(failure) => {
        cancel(); clearProtectedData(); setMutationError(failure);
      }} onUpdated={(updated) => {
        setDetail(updated); setSuccess('Offering updated successfully.');
        setResult((previous) => previous ? { ...previous, data: previous.data.map((value) => value._id === updated._id ? updated : value) } : previous);
      }} />}
      {!loading && <OfferingDeleteActions key={`delete:${detail._id}:${detail.updatedAt}:${detail.slots.length}`} offering={detail} csrfToken={csrfToken} busy={mutating}
        onBusyChange={setMutating} onDeleted={deleted} onUnauthorized={(failure) => {
          cancel(); clearProtectedData(); setMutationError(failure);
        }} />}
    </section>}
  </main>;
}
