import '@/features/course-offerings/course-offerings.css';
import { toast } from 'sonner';
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Plus, Copy, Eye, Trash2 } from 'lucide-react';

import { Button } from "@/components/ui/button";
import { Pencil } from "lucide-react";
import AdvisorPageHeader from "@/components/advising/AdvisorPageHeader.jsx";
import { Breadcrumbs } from "@/components/Breadcrumbs.jsx";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import {
  getOffering,
  listOfferings,
} from "@/api/courseOfferingsApi";

import { useAcademicTerms } from "@/features/student-scheduling/useAcademicTerms.js";

import { OfferingDeleteActions } from "@/features/course-offerings/OfferingDeleteActions";

import {
  offeringAfterSlotDeletion,
  listAfterOfferingDeletion,
} from "@/features/course-offerings/offeringDeletion";

import { OfferingUpdateForm } from "@/features/course-offerings/OfferingUpdateForm";

import { CourseOfferingsList } from "@/features/course-offerings/CourseOfferingsList";

import { CourseOfferingDetails } from "@/features/course-offerings/CourseOfferingDetails";

import { OfferingError } from "@/features/course-offerings/CourseOfferingFields";

import { useOfferingRequest } from "@/features/course-offerings/useOfferingRequest";


export function CourseOfferingsPage() {
  const heading = useRef(null);
  // Keep pagination stable when the selected summary grows or collapses.
  const pageSize = 7;
  const [expandedInstructorsFor, setExpandedInstructorsFor] = useState(null);
  const location = useLocation();
  const navigate = useNavigate();
  const creationToastShown = useRef(false);

  // Show the existing Sonner success toast once after creation, then clear the flag.
  useEffect(() => {
    if (!location.state?.courseOfferingCreated || creationToastShown.current) return;
    creationToastShown.current = true;
    toast.success('Course offering created successfully.');
    const { courseOfferingCreated, ...remainingState } = location.state;
    navigate(`${location.pathname}${location.search}${location.hash}`, {
      replace: true,
      state: remainingState,
    });
  }, [location.pathname, location.search, location.hash, location.state, navigate]);

  const [searchParams, setSearchParams] = useSearchParams();
  // Cache complete list pages (per term, page and responsive page size).
  // Selecting an offering in a loaded page must not trigger a network request.
  const pageCache = useRef(new Map());
  const cacheKey = (term, page, size) => `${term}:${page}:${size}`;
  const historyPage = Number.isInteger(location.state?.courseOfferingsPage) && location.state.courseOfferingsPage > 0
    ? location.state.courseOfferingsPage : 1;

  const initialTerm =
    searchParams.get("termId") ?? "";

  const initialOffering =
    searchParams.get("offeringId");

  const {
    status: termsStatus,
    terms,
    error: termsError,
  } = useAcademicTerms();

  const [termInput, setTermInput] =
    useState(initialTerm);

  const [termId, setTermId] =
    useState("");

  const [result, setResult] =
    useState(null);

  const [detail, setDetail] =
    useState(null);

  const [highlightedId, setHighlightedId] = useState(null);
  const [editing, setEditing] = useState(false);

  const [csrfToken, setCsrfToken] =
    useState("");

  const [mutating, setMutating] =
    useState(false);

  const [
    mutationError,
    setMutationError,
  ] = useState(null);

  const {
    pending: loading,
    error,
    cancel,
    run,
  } = useOfferingRequest();


  // Bookmarked term IDs always win. Otherwise open on Winter 2026/2027.
  const defaultTerm = terms.find(term => term.academicYear === '2026/2027' && term.season === 'WINTER') ?? terms[0];
  const selectedTermId = termInput || String(defaultTerm?._id ?? '');

  const selectedTerm =
    terms.find(
      (term) =>
        String(term._id) ===
        selectedTermId,
    );


  // Select a default term once, without an additional click or form submission.
  // Updating the URL triggers the existing abort-safe, cached loading effect.
  useEffect(() => {
    if (termsStatus !== 'success' || initialTerm || !selectedTermId) return;
    const params = new URLSearchParams(searchParams);
    params.set('termId', selectedTermId);
    params.delete('offeringId');
    setSearchParams(params, { replace: true, state: { ...location.state, courseOfferingsPage: 1 } });
  }, [termsStatus, initialTerm, selectedTermId, searchParams, setSearchParams, location.state]);

  function clearProtectedData() {
    pageCache.current.clear();
    setResult(null);
    setDetail(null);
    setEditing(false);
    setCsrfToken("");
  }


  function rejected(failure) {
    if (failure.status === 401) {
      clearProtectedData();
    }
  }


  // Keep authoritative local updates available when history restores this list.
  useEffect(() => {
    if (result && termId) pageCache.current.set(cacheKey(termId, result.meta.page, result.meta.pageSize ?? pageSize), result);
  }, [result, termId, pageSize]);

  useEffect(() => {
    cancel();
    setDetail(null);
    setEditing(false);
    setMutationError(null);
    setTermInput(initialTerm);
    if (!initialTerm) {
      setResult(null);
      setTermId("");
      return cancel;
    }

    const listResult = pageCache.current.get(cacheKey(initialTerm, historyPage, pageSize)) ?? null;
    setResult(listResult);
    setTermId(initialTerm);
    if (!initialOffering && listResult) return cancel;

    run(async (signal) => {
      const [list, offering] = await Promise.all([
        listResult ?? listOfferings({ termId: initialTerm, page: historyPage, pageSize }, { signal }),
        initialOffering ? getOffering(initialOffering, initialTerm, { signal }) : null,
      ]);
      return { list, offering };
    }, ({ list, offering }) => {
      pageCache.current.set(cacheKey(initialTerm, list.meta.page, list.meta.pageSize ?? pageSize), list);
      setResult(list);
      setDetail(offering?.data ?? null);
    }, rejected);
    return cancel;
  }, [initialTerm, initialOffering, historyPage, pageSize, run, cancel]);

  function listUrl(selectedTerm, page, { offeringId, replace = true } = {}) {
    const params = new URLSearchParams(searchParams);
    params.set("termId", selectedTerm);
    if (offeringId) params.set("offeringId", offeringId);
    else params.delete("offeringId");
    setSearchParams(params, { replace, state: {
      ...location.state,
      ...(location.state?.courseOfferingCreated && initialOffering && !location.state.courseOfferingCreatedId
        ? { courseOfferingCreatedId: initialOffering } : {}),
      courseOfferingsPage: page,
      // Only a push from an actual list proves which entry immediately precedes details.
      courseOfferingsListEntry: offeringId && !replace && !initialOffering && initialTerm === selectedTerm
        ? { key: location.key, pathname: location.pathname, search: searchParams.toString(), termId: selectedTerm, page }
        : null,
    } });
  }

  function returnToList() {
    cancel();
    setDetail(null);
    setEditing(false);
    const fromList = location.state?.courseOfferingsListEntry;
    const listParams = new URLSearchParams(searchParams);
    listParams.delete("offeringId");
    if (initialOffering && fromList?.key && fromList.pathname === location.pathname &&
      fromList.termId === initialTerm && fromList.page === historyPage && fromList.search === listParams.toString()) {
      navigate(-1);
    } else {
      // Deep links have no proven predecessor: replace this entry with its term list.
      listUrl(termId || initialTerm, result?.meta.page ?? historyPage);
    }
    heading.current?.focus();
  }


  function list(
    selectedTerm,
    page = 1,
  ) {
    setMutationError(null);

    const cached = pageCache.current.get(cacheKey(selectedTerm, page, pageSize));
    if (cached) {
      cancel();
      setTermId(selectedTerm);
      setResult(cached);
      setDetail(null);
      listUrl(selectedTerm, cached.meta.page);
      return;
    }

    return run(
      (signal) =>
        listOfferings(
          {
            termId: selectedTerm,
            page,
            pageSize,
          },
          { signal },
        ),

      (value) => {
        pageCache.current.set(cacheKey(selectedTerm, value.meta.page, value.meta.pageSize ?? pageSize), value);
        setTermId(selectedTerm);
        setResult(value);
        setDetail(null);
        listUrl(selectedTerm, value.meta.page);
      },

      rejected,
    );
  }


  function handleTermChange(value) {
    if (value === selectedTermId) return;
    cancel();
    setTermInput(value);
    setResult(null);
    setDetail(null);
    setHighlightedId(null);
    setMutationError(null);
    // Selecting a term immediately loads its first page.
    listUrl(value, 1);
  }


  function select(offeringId) {
    setMutationError(null);
    if (offeringId !== initialOffering || termId !== initialTerm) {
      cancel();
      setDetail(null);
      listUrl(termId, result?.meta.page ?? 1, { offeringId, replace: false });
      return;
    }
    // Reload the current URL without adding another history entry.
    run((signal) => getOffering(offeringId, termId, { signal }),
      (value) => setDetail(value.data), rejected);
  }


  function deleted({ slotId }) {
    const offeringId = detail._id;

    heading.current?.focus();

    setMutationError(null);

    toast.success(slotId ? "Slot deleted successfully." : "Offering deleted successfully.");

    // Mutations invalidate cached pages; the current page is refreshed below.
    pageCache.current.clear();
    if (slotId) {
      setDetail((previous) =>
        offeringAfterSlotDeletion(
          previous,
          slotId,
        ),
      );

      setResult((previous) =>
        previous
          ? {
              ...previous,

              data: previous.data.map(
                (value) =>
                  value._id ===
                  offeringId
                    ? offeringAfterSlotDeletion(
                        value,
                        slotId,
                      )
                    : value,
              ),
            }
          : previous,
      );

      run(
        (signal) =>
          getOffering(
            offeringId,
            termId,
            { signal },
          ),

        (value) => {
          setDetail(value.data);

          setResult((previous) =>
            previous
              ? {
                  ...previous,

                  data: previous.data.map(
                    (item) =>
                      item._id ===
                      offeringId
                        ? value.data
                        : item,
                  ),
                }
              : previous,
          );
        },

        rejected,
      );
    } else {
      const remaining =
        listAfterOfferingDeletion(
          result,
          offeringId,
        );

      setDetail(null);
      setResult(remaining);

      run(
        (signal) =>
          listOfferings(
            {
              termId,
              page: remaining?.meta.page ?? 1,
              pageSize,
            },
            { signal },
          ),

        (value) => {
          pageCache.current.set(cacheKey(termId, value.meta.page, value.meta.pageSize ?? pageSize), value);
          setResult(value);
          listUrl(termId, value.meta.page);
        },

        rejected,
      );
    }
  }



  const selectedOffering = result?.data.find(item => item._id === highlightedId)
    ?? result?.data[0] ?? null;

  // Derive the summary from the selected row, without fetching again.
  // Dedupe instructors who teach more than one slot.
  const selectedInstructors = selectedOffering
    ? [...new Set((selectedOffering.slots ?? []).flatMap(slot =>
        (slot.instructors ?? []).map(instructor => instructor?.fullName).filter(Boolean),
      ))]
    : [];
  const instructorsExpanded = selectedOffering?._id === expandedInstructorsFor;
  const visibleInstructors = instructorsExpanded
    ? selectedInstructors
    : selectedInstructors.slice(0, 4);

  const editor = detail && !loading && (
    <OfferingUpdateForm
      key={`${detail._id}:${detail.updatedAt}:${detail.slots.length}`}
      busy={mutating}
      offering={detail}
      csrfToken={csrfToken}
      setCsrfToken={setCsrfToken}
      onBusyChange={setMutating}
      onCancel={() => setEditing(false)}
      onUnauthorized={() => { cancel(); clearProtectedData(); setMutationError({ message: 'Your session expired. Please sign in again.' }); }}
      onUpdated={(updated, { returnToDetails = false } = {}) => {
        pageCache.current.clear();
        setDetail(updated);
        toast.success('Course offering updated successfully.');
        if (returnToDetails) setEditing(false);
        setResult(previous => previous ? {
          ...previous,
          data: previous.data.map(item => item._id === updated._id ? updated : item),
        } : previous);
      }}
    />
  );

  return <main className="course-offerings-workspace advisor-directory-page guc-redesigned-directory guc-attention-page admin-terms-page" aria-busy={loading || mutating}>
    {!detail && <AdvisorPageHeader
      eyebrow="ADMINISTRATOR PORTAL"
      title="Course Offerings"
      description="Manage offerings, teaching groups, and publication."
      headingRef={heading}
      action={<div className="co-header-actions">
        <Button render={<Link to="/admin/course-offerings" />} nativeButton={false} className="co-primary-action"><Plus className="size-4" />Add Offering</Button>
        <Button variant="outline" render={<Link to="/admin/course-offerings/duplicate" />} nativeButton={false}><Copy className="size-4" />Duplicate</Button>
      </div>}
    />}
    {detail && <div className="co-editor-heading">
      <Breadcrumbs items={[{label:'Course Offerings',onClick:returnToList},{label:editing?'Edit Offering':'Offering Details'}]} />
      <h1>{editing ? 'Edit Course Offering' : `${detail.course?.courseCode ?? detail.courseId} — ${detail.course?.name ?? 'Course Offering'}`}</h1>
      <p>{editing ? 'Update the details and teaching slots for this offering.' : 'Review eligibility, lecture, tutorial and lab groups.'}</p>
    </div>}

    <OfferingError error={error ?? mutationError} />

    {!detail && <>
      <div className="co-overview">
        <section key={selectedOffering?._id ?? 'no-offering'} className="co-selected-card co-summary-transition" aria-label="Selected offering">
          <p className="co-eyebrow">SELECTED OFFERING</p>
          {loading || termsStatus === 'loading' ? <div className="co-summary-skeleton" role="status" aria-label="Loading selected offering">
            <span className="sr-only">Loading selected offering</span>
            <span className="co-skeleton co-skeleton-title" />
            <span className="co-skeleton co-skeleton-name" />
            <span className="co-skeleton co-skeleton-status" />
            <div className="co-selected-stats" aria-hidden="true">{Array.from({length:5}, (_, index) => <span key={index} className="co-skeleton co-skeleton-stat" />)}</div>
          </div> : selectedOffering ? <>
            <h2>{selectedOffering.course?.courseCode ?? selectedOffering.courseId}</h2>
            <p className="co-selected-name">{selectedOffering.course?.name ?? 'Course reference unavailable'}</p>
            <dl className="co-selected-stats">
              <div><dt>Term</dt><dd>{selectedTerm ? `${selectedTerm.season} ${selectedTerm.academicYear}` : '—'}</dd></div>
              <div><dt>Eligible</dt><dd>{selectedOffering.eligibleGroups?.length ? <ul className="co-summary-list">{selectedOffering.eligibleGroups.map((group, index) => <li key={`${group.major}-${group.semester}-${index}`}>{group.major} Semester {group.semester}</li>)}</ul> : 'Not specified'}</dd></div>
              <div><dt>Instructors{selectedInstructors.length > 4 ? ` (${selectedInstructors.length} assigned)` : ''}</dt><dd>
                {selectedInstructors.length ? <>
                  <ul className="co-summary-list">{visibleInstructors.map(name => <li key={name}>{name}</li>)}</ul>
                  {selectedInstructors.length > 4 && <button
                    type="button"
                    className="co-summary-expand"
                    aria-expanded={instructorsExpanded}
                    onClick={() => setExpandedInstructorsFor(instructorsExpanded ? null : selectedOffering._id)}
                  >{instructorsExpanded ? 'Show less' : `Show all ${selectedInstructors.length} instructors`}</button>}
                </> : 'No instructors recorded'}
              </dd></div>
            </dl>
            <Button className="co-view-button" onClick={() => select(selectedOffering._id)} disabled={loading || mutating}><Eye className="size-4" />View Details</Button>
          </> : <p className="co-empty-message">No offerings for the selected term.</p>}
        </section>
        <section className="co-list-card" aria-label="All offerings">
          <div className="co-list-toolbar">
            <div className="co-list-heading">
              <h2>All Offerings</h2>
              <p className="co-list-subtitle">Select an offering to view its dates and details in the card beside the table.</p>
            </div>
            <div className="co-term-picker">
              <label htmlFor="course-offering-term">Academic Term</label>
              {termsStatus === 'error' && <p role="alert">{termsError}</p>}
              {termsStatus === 'loading' ? <span className="co-skeleton co-skeleton-term" aria-label="Loading academic terms" /> : (
                <Select value={selectedTermId} onValueChange={handleTermChange} disabled={mutating || termsStatus !== 'success'}>
                  <SelectTrigger id="course-offering-term"><SelectValue>{selectedTerm ? `${selectedTerm.season} ${selectedTerm.academicYear}` : 'Select an academic term'}</SelectValue></SelectTrigger>
                  <SelectContent>{terms.map(value => <SelectItem key={value._id} value={String(value._id)}>{value.season} {value.academicYear}</SelectItem>)}</SelectContent>
                </Select>
              )}
            </div>
          </div>
          {(loading || termsStatus === 'loading') && <CourseOfferingsList loading pageSize={pageSize} />}
          {!result && !loading && termsStatus === 'success' && <p className="co-empty-message">No offerings are loaded for this term.</p>}
          {result && !loading && <CourseOfferingsList result={result} pageSize={pageSize}
            highlightedId={highlightedId ?? selectedOffering?._id}
            busy={loading || mutating} onSelect={setHighlightedId}
            onPage={page => list(termId,page)} />}
        </section>
      </div>
    </>}

    {detail && <section className="co-detail-workspace">
      {!editing && <>
        <OfferingDeleteActions key={`delete:${detail._id}`} offering={detail}
          csrfToken={csrfToken} busy={mutating} onBusyChange={setMutating}
          onDeleted={deleted} onUnauthorized={failure => { cancel(); clearProtectedData(); setMutationError(failure); }}>
          {({ onDeleteOffering, onDeleteSlot, deleteDisabled }) => <CourseOfferingDetails
            offering={detail} onDeleteSlot={onDeleteSlot} deleteDisabled={deleteDisabled}>
            <div className="co-detail-actions">
              <Button variant="destructive" type="button" onClick={onDeleteOffering} disabled={deleteDisabled}>
                <Trash2 className="size-4" aria-hidden="true" />Delete Offering
              </Button>
              <Button type="button" onClick={() => setEditing(true)} disabled={mutating} className="co-primary-action"><Pencil className="h-4 w-4" />
<span>Edit Offering</span></Button>
            </div>
          </CourseOfferingDetails>}
        </OfferingDeleteActions>
      </>}
      {editing && editor}
    </section>}
  </main>;
}
