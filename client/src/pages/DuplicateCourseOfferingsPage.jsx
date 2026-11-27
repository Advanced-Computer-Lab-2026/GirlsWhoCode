import { SkeletonLine } from '@/components/shared/ApprovedSkeletons.jsx';
import '@/features/course-offerings/course-offerings.css';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Link } from 'react-router-dom';
import { CalendarDays, CheckCircle2, CircleAlert, Copy, LoaderCircle } from 'lucide-react';
import '@/features/course-offerings/duplicate-result.css';
import SearchableDropdown from '@/components/shared/SearchableDropdown';
import { Button } from '@/components/ui/button';
import { Breadcrumbs } from '@/components/Breadcrumbs.jsx';
import { useAcademicTerms } from '@/features/student-scheduling/useAcademicTerms';
import { LINK_CLASS } from '@/features/course-offerings/offeringPresentation';
import { listOfferings } from '@/api/courseOfferingsApi';
import { duplicateOfferings } from '@/api/sprint2Scheduling';

const BATCH_SIZE = 100; // Existing backend duplication validator allows 1–100 IDs per request.
const termLabel = (term) => term ? `${term.season} ${term.academicYear}` : 'Select a term';

export function DuplicateCourseOfferingsPage() {
  const { status, terms } = useAcademicTerms();
  const [sourceTermId, setSourceTermId] = useState('');
  const [targetTermId, setTargetTermId] = useState('');
  const [pending, setPending] = useState(false);
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const request = useRef(null);
  useEffect(() => () => request.current?.abort(), []);

  const sourceTerm = terms.find((term) => String(term._id) === sourceTermId);
  const targetTerm = terms.find((term) => String(term._id) === targetTermId);
  const chronological = Boolean(sourceTerm && targetTerm &&
    new Date(sourceTerm.termStartDate) < new Date(targetTerm.termStartDate));
  const valid = status === 'success' && chronological && !pending;

  function changeTerm(setter, value) {
    setter(value);
    setResult(null);
    setError('');
    setProgress(null);
  }

  async function handleDuplicate(event) {
    event.preventDefault();
    if (!valid || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setPending(true);
    setResult(null);
    setError('');
    setProgress(null);
    const completed = { copied: [], skipped: [], conflicts: [], targetTermId, sourceTermId };
    try {
      // The UI duplicates ALL offerings; IDs are gathered internally because
      // the existing backend requires explicit IDs and accepts at most 100.
      const ids = [];
      for (let page = 1; ; page += 1) {
        const response = await listOfferings({ termId: sourceTermId, page, pageSize: BATCH_SIZE }, { signal: controller.signal });
        ids.push(...response.data.map((offering) => String(offering._id)));
        if (page >= response.meta.totalPages) break;
      }
      if (controller.signal.aborted) return;
      if (ids.length === 0) {
        setError('There are no course offerings in the selected source term.');
        return;
      }
      setProgress({ done: 0, total: ids.length });
      for (let offset = 0; offset < ids.length; offset += BATCH_SIZE) {
        const offeringIds = ids.slice(offset, offset + BATCH_SIZE);
        const response = await duplicateOfferings({ sourceTermId, targetTermId, offeringIds }, { signal: controller.signal });
        if (controller.signal.aborted) return;
        completed.copied.push(...(response.data.copied ?? []));
        completed.skipped.push(...(response.data.skipped ?? []));
        completed.conflicts.push(...(response.data.conflicts ?? []));
        setProgress({ done: Math.min(offset + BATCH_SIZE, ids.length), total: ids.length });
      }
      setResult({ ...completed, total: ids.length, complete: true });
      toast.success('Course offerings duplicated successfully.');
    } catch (failure) {
      if (!controller.signal.aborted) {
        const partial = completed.copied.length + completed.skipped.length;
        if (partial) setResult({ ...completed, complete: false });
        setError(partial
          ? 'Duplication stopped before all offerings were processed. Earlier batches may have been saved. Review the target term before retrying.'
          : failure?.code === 'INVALID_SOURCE_OFFERING'
            ? 'An existing source offering cannot be copied as-is. Review its required fields and try again.'
            : failure?.code === 'INVALID_SOURCE_TERM'
              ? 'The source term must start before the target term.'
              : 'Unable to duplicate offerings. Please review the selected terms and try again.');
      }
    } finally {
      if (request.current === controller) request.current = null;
      if (!controller.signal.aborted) setPending(false);
    }
  }

  return <main className="course-offerings-workspace co-duplicate-page space-y-5" aria-busy={pending}>
    <Breadcrumbs items={[{ label: 'Course Offerings', to: '/admin/course-offerings/view' }, { label: 'Duplicate Offerings' }]} />
    <header className="co-duplicate-header">
      <h1>Duplicate Course Offerings</h1>
      <p>Copy all course offerings from a previous term to an existing target term.</p>
    </header>
    <section className="co-duplicate-card" aria-label="Duplicate course offerings">
      <form noValidate onSubmit={handleDuplicate} className="space-y-4">
        <h2 className="co-section-header"><CalendarDays size={17} aria-hidden="true" />Select Academic Terms</h2>
        <div className="co-duplicate-terms grid gap-4 sm:grid-cols-2">
          <div className="space-y-1">
            <label htmlFor="co-duplicate-source-term" className="text-sm font-medium">Source Term <span className="text-destructive" aria-hidden="true">*</span></label>
            <SearchableDropdown id="co-duplicate-source-term" value={sourceTermId}
              options={terms.map((term) => ({ value: String(term._id), label: termLabel(term) }))}
              onChange={(value) => changeTerm(setSourceTermId, value)} disabled={pending || status !== 'success'} placeholder="Select source term" />
          </div>
          <div className="space-y-1">
            <label htmlFor="co-duplicate-target-term" className="text-sm font-medium">Target Term <span className="text-destructive" aria-hidden="true">*</span></label>
            <SearchableDropdown id="co-duplicate-target-term" value={targetTermId}
              options={terms.filter((term) => String(term._id) !== sourceTermId).map((term) => ({ value: String(term._id), label: termLabel(term) }))}
              onChange={(value) => changeTerm(setTargetTermId, value)} disabled={pending || status !== 'success'} placeholder="Select target term" />
          </div>
        </div>
        {status === 'loading' && <div role="status" aria-busy="true" aria-label="Loading academic terms"><SkeletonLine width="45%" /></div>}
        {status === 'error' && <p role="alert" className="text-sm text-destructive">Unable to load academic terms. Refresh and try again.</p>}
        {status === 'success' && terms.length === 0 && <p className="text-sm text-muted-foreground">No academic terms are available.</p>}
        {sourceTermId && targetTermId && !chronological && <p role="alert" className="text-sm text-destructive">Source term must start before target term.</p>}
        <p className="text-sm text-muted-foreground">All source offerings will be copied as unpublished. Existing target offerings will be skipped, and scheduling conflicts will be reported for review.</p>
        {pending && progress && <p role="status" className="text-sm text-muted-foreground">Processing {progress.done} of {progress.total} source offerings…</p>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <div className="co-duplicate-actions">
          <Button type="button" variant="outline" render={<Link to="/admin/course-offerings/view" />} nativeButton={false} disabled={pending}>Cancel</Button>
          <Button type="submit" className="co-primary-action" disabled={!valid}>
            {pending ? <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
            {pending ? 'Duplicating…' : 'Duplicate Offerings'}
          </Button>
        </div>
      </form>
      {result && <div className={`co-duplicate-result ${result.complete ? 'co-duplicate-result--success' : 'co-duplicate-result--partial'}`}
        role="status" aria-live="polite" aria-label="Duplication summary">
        {result.complete ? <CheckCircle2 size={22} aria-hidden="true" /> : <CircleAlert size={22} aria-hidden="true" />}
        <div className="co-duplicate-result-content">
          <strong>{result.complete ? 'Duplication completed successfully' : 'Duplication partially completed'}</strong>
          <p>{result.complete ? 'The source term has been processed.' : 'Some source offerings may not have been processed. Review the target term before retrying.'} Copied offerings are unpublished.</p>
          <div className="co-duplicate-result-counts" aria-label="Duplication counts">
            <span>Copied <strong>{result.copied.length}</strong></span>
            <span>Skipped <strong>{result.skipped.length}</strong></span>
            <span>Conflicts <strong>{result.conflicts.length}</strong></span>
          </div>
          {result.conflicts.length > 0 && <div className="co-duplicate-result-conflicts">
            <strong>Conflicts to review</strong>
            <ul>{result.conflicts.map((conflict, index) =>
              <li key={index}>{conflict.courseCode ? `${conflict.courseCode}: ` : ''}{conflict.message ?? 'A scheduling conflict requires review.'}</li>)}</ul>
          </div>}
          {result.skipped.length > 0 && <p>Existing target offerings were skipped rather than overwritten.</p>}
          <p className="co-duplicate-result-hint">Review the copied offerings and publish them when ready.</p>
          <Link className={LINK_CLASS} to={`/admin/course-offerings/view?${new URLSearchParams({ termId: result.targetTermId })}`}>Review target term offerings</Link>
        </div>
      </div>}
    </section>
  </main>;
}
