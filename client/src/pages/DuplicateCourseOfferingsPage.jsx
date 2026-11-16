import '@/features/course-offerings/course-offerings.css';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Copy, LoaderCircle, ScanSearch } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAcademicTerms } from '@/features/student-scheduling/useAcademicTerms';
import { OfferingError } from '@/features/course-offerings/CourseOfferingFields';
import { OfferingFeedback } from '@/features/course-offerings/OfferingFeedback';
import { FIELD_CLASS, LINK_CLASS } from '@/features/course-offerings/offeringPresentation';
import { listOfferings } from '@/api/courseOfferingsApi';
import { duplicateOfferings, previewOfferingDuplication } from '@/api/sprint2Scheduling';

export function DuplicateCourseOfferingsPage() {
  const { status, terms, error: termError } = useAcademicTerms();
  const [sourceTermId, setSource] = useState('');
  const [targetTermId, setTarget] = useState('');
  const [source, setOfferings] = useState({ termId: '', status: 'idle', values: [], error: null });
  const [selected, setSelected] = useState([]);
  const [confirm, setConfirm] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);
  const [preview, setPreview] = useState(null);
  const request = useRef(null);
  const previewRequest = useRef(null);
  useEffect(() => () => { request.current?.abort(); previewRequest.current?.abort(); }, []);
  useEffect(() => {
    if (!sourceTermId) return;
    const controller = new AbortController();
    (async () => {
      const values = [];
      for (let page = 1; ; page++) {
        const response = await listOfferings({ termId: sourceTermId, page, pageSize: 100 }, { signal: controller.signal });
        values.push(...response.data);
        if (page >= response.meta.totalPages) break;
      }
      if (!controller.signal.aborted) setOfferings({ termId: sourceTermId, status: 'success', values, error: null });
    })().catch(error => {
      if (!controller.signal.aborted) setOfferings({ termId: sourceTermId, status: 'error', values: [], error });
    });
    return () => controller.abort();
  }, [sourceTermId]);
  useEffect(() => {
    // Returning from another tab may follow external edits. Require a fresh preview.
    if (typeof window === 'undefined') return;
    const invalidate = () => { previewRequest.current?.abort(); setPreview(null); setConfirm(false); };
    window.addEventListener('focus', invalidate);
    return () => window.removeEventListener('focus', invalidate);
  }, []);
  function invalidate() {
    previewRequest.current?.abort(); previewRequest.current = null;
    setPreview(null); setConfirm(false); setError(null); setResult(null);
  }
  function changeTerm(setter, value) { invalidate(); setter(value); setSelected([]); }
  const key = JSON.stringify([sourceTermId, targetTermId, selected]);
  const loaded = source.termId === sourceTermId && source.status === 'success';
  const ready = loaded && targetTermId && selected.length > 0 && selected.length <= 100;
  const currentPreview = preview?.key === key && preview.status === 'success' ? preview.data : null;
  async function loadPreview() {
    if (!ready || previewRequest.current) return;
    const controller = new AbortController(); previewRequest.current = controller;
    setConfirm(false); setError(null); setPreview({ key, status: 'loading' });
    try {
      const response = await previewOfferingDuplication({ sourceTermId, targetTermId, offeringIds: selected }, { signal: controller.signal });
      if (!controller.signal.aborted) setPreview({ key, status: 'success', data: response.data });
    } catch (failure) {
      if (!controller.signal.aborted) { setPreview(null); setError(failure); }
    } finally { if (previewRequest.current === controller) previewRequest.current = null; }
  }
  async function duplicate() {
    if (request.current || !currentPreview) return;
    const controller = new AbortController(); request.current = controller;
    setPending(true); setError(null); setResult(null);
    try {
      const response = await duplicateOfferings({ sourceTermId, targetTermId, offeringIds: selected }, { signal: controller.signal });
      if (!controller.signal.aborted) { setResult(response.data); setConfirm(false); setSelected([]); setPreview(null); }
    } catch (failure) { if (!controller.signal.aborted) { setError(failure); setConfirm(false); setPreview(null); } }
    finally { request.current = null; if (!controller.signal.aborted) setPending(false); }
  }
  const label = term => term ? `${term.academicYear} · ${term.season}` : 'Select a term';
  return <main className="course-offerings-workspace co-duplicate-page space-y-6" aria-busy={pending}>
    <Button className="co-duplicate-back" variant="ghost" render={<Link to="/admin/course-offerings/view" />} nativeButton={false}><ArrowLeft aria-hidden="true" />Back to Course Offerings</Button>
    <header className="co-duplicate-header space-y-2"><h1 className="flex items-center gap-2 text-3xl font-semibold"><Copy aria-hidden="true" />Duplicate Course Offerings</h1>
      <p className="text-sm text-muted-foreground">Select terms and courses, preview conflicts, then confirm unpublished copies.</p></header>
    <OfferingFeedback>Source must precede target. Existing target courses are skipped. Copies have no student assignments; conflicting drafts require review before publication.</OfferingFeedback>
    {status === 'loading' && <p role="status">Loading academic terms…</p>}
    {status === 'error' && <p role="alert">{termError}</p>}
    {status === 'success' && !terms.length && <p role="status">No academic terms are available.</p>}
    <fieldset disabled={pending || status !== 'success'} className="space-y-4 rounded-lg border border-border p-4 sm:p-5">
      <legend className="px-2 font-semibold">1–2. Choose source and target terms</legend>
      <div className="co-duplicate-terms grid gap-4 sm:grid-cols-2">
        <label className="space-y-1">Source academic year and season<select className={FIELD_CLASS} value={sourceTermId} onChange={event => changeTerm(setSource, event.target.value)}><option value="">Select source term</option>{terms.map(term => <option key={term._id} value={term._id}>{label(term)}</option>)}</select></label>
        <label className="space-y-1">Target academic term<select className={FIELD_CLASS} value={targetTermId} onChange={event => changeTerm(setTarget, event.target.value)}><option value="">Select target term</option>{terms.filter(term => term._id !== sourceTermId).map(term => <option key={term._id} value={term._id}>{label(term)}</option>)}</select></label>
      </div>
      <section aria-label="Source offerings" className="space-y-3"><h2 className="font-semibold">3. Select source offerings <span className="co-selection-count text-sm font-normal text-muted-foreground" role="status">({selected.length} selected)</span></h2>
        {sourceTermId && !loaded && source.termId !== sourceTermId && <p role="status">Loading source offerings…</p>}
        {source.termId === sourceTermId && <OfferingError error={source.error} />}
        {loaded && !source.values.length && <p role="status">No offerings exist in the source term.</p>}
        {loaded && source.values.length > 0 && <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" size="sm" onClick={() => { invalidate(); setSelected(source.values.slice(0, 100).map(item => item._id)); }}>Select up to 100 offerings</Button><Button type="button" variant="ghost" size="sm" onClick={() => { invalidate(); setSelected([]); }}>Clear selection</Button></div>}
        {loaded && <ul className="grid gap-2 sm:grid-cols-2">{source.values.map(offering => <li key={offering._id}><label className="flex h-full items-start gap-3 rounded-lg border border-border p-3"><input className="mt-1" type="checkbox" checked={selected.includes(offering._id)} onChange={event => { invalidate(); setSelected(ids => event.target.checked ? [...ids, offering._id] : ids.filter(id => id !== offering._id)); }} /><span><span className="block font-medium">{offering.course?.courseCode} — {offering.course?.name}</span><span className="text-sm text-muted-foreground">{offering.slots.length} teaching slots</span></span></label></li>)}</ul>}
      </section>
      {selected.length > 100 && <p role="alert">Select at most 100 offerings per operation.</p>}
      <section className="space-y-3" aria-label="Conflict preview"><h2 className="font-semibold">4. Preview and review</h2>
        <Button type="button" variant="outline" disabled={!ready || preview?.status === 'loading'} onClick={loadPreview}><ScanSearch aria-hidden="true" />{preview?.status === 'loading' ? 'Checking conflicts…' : 'Preview conflicts'}</Button>
        <p className="text-sm text-muted-foreground">Read-only and informational. Confirming duplication revalidates current data. Refresh this preview after external changes.</p>
        {currentPreview && <><OfferingFeedback kind={currentPreview.conflicts.length ? 'warning' : 'success'}>
          <p>{currentPreview.conflicts.length ? `${currentPreview.conflicts.length} timetable warning(s). Conflicting copies stay unpublished.` : 'No conflicts detected.'}</p>
          <p>{currentPreview.copied.length} will be copied · {currentPreview.skipped.length} will be skipped</p>
          <ul className="space-y-2">{currentPreview.conflicts.map((warning, index) => <li key={index}><strong>{warning.sourceCourseCode} — {warning.sourceCourseName}</strong><p>{warning.message}</p>{warning.targetCourseName && <p>Other course: {warning.targetCourseCode} — {warning.targetCourseName}</p>}</li>)}</ul>
        </OfferingFeedback>
        {currentPreview.skipped.length > 0 && <OfferingFeedback><ul>{currentPreview.skipped.map(skip => <li key={skip.sourceOfferingId}>{skip.courseCode} — {skip.name}: already exists in target; will be skipped.</li>)}</ul></OfferingFeedback>}
        <Button className="co-primary-action" type="button" onClick={() => setConfirm(true)}>Review duplication</Button></>}
      </section>
      {confirm && currentPreview && <section aria-label="Confirm duplication" className="space-y-3 rounded-lg bg-muted p-4"><h2 className="font-semibold">5. Confirm unpublished copies</h2><p>Duplicate {selected.length} offering(s) from {label(terms.find(term => term._id === sourceTermId))} into {label(terms.find(term => term._id === targetTermId))}? Copies will be unpublished. Existing target courses will not be overwritten.</p><div className="flex flex-wrap gap-2"><Button className="co-primary-action" type="button" onClick={duplicate}>{pending && <LoaderCircle aria-hidden="true" className="animate-spin motion-reduce:animate-none" />}{pending ? 'Duplicating…' : 'Confirm duplication'}</Button><Button type="button" variant="outline" onClick={() => setConfirm(false)}>Cancel</Button></div></section>}
    </fieldset>
    <OfferingError error={error} />
    {result && <section className="space-y-3" aria-label="Duplication results"><h2 className="text-lg font-semibold">6. Duplication summary</h2>
      <OfferingFeedback kind="success">Duplication completed: {result.copied.length} copied · {result.skipped.length} skipped · {result.conflicts.length} conflicts. All copies are unpublished.</OfferingFeedback>
      <ul className="space-y-2">{result.copied.map(copy => <li key={copy.offeringId} className="space-y-2 rounded-lg border border-border p-3"><p className="font-medium">{copy.courseCode} — {copy.name}: unpublished copy created</p>{copy.warnings?.length > 0 && <OfferingFeedback kind="warning"><ul className="space-y-2">{copy.warnings.map((warning, index) => <li key={index}>{warning.message ?? `${warning.code}: day ${warning.day}, ${warning.startTime}–${warning.endTime}, ${warning.room}`}</li>)}</ul></OfferingFeedback>}</li>)}</ul>
      {result.skipped.length > 0 && <OfferingFeedback><ul>{result.skipped.map(skip => <li key={skip.sourceOfferingId}>{skip.courseCode} — {skip.name}: existing target course skipped; no overwrite</li>)}</ul></OfferingFeedback>}
      <Link className={LINK_CLASS} to={`/admin/course-offerings/view?${new URLSearchParams({ termId: result.targetTermId })}`}>Review target term offerings</Link></section>}
  </main>;
}
