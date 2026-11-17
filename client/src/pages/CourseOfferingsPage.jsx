import '@/features/course-offerings/course-offerings.css';
import { OfferingFeedback } from '@/features/course-offerings/OfferingFeedback';
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import {
  CalendarDays,
  Plus,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import AdvisorPageHeader from "@/components/advising/AdvisorPageHeader.jsx";

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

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
  const location = useLocation();
  const navigate = useNavigate();

  const [searchParams, setSearchParams] = useSearchParams();
  const cachedList = useRef(null);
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

  const [csrfToken, setCsrfToken] =
    useState("");

  const [mutating, setMutating] =
    useState(false);

  const [success, setSuccess] =
    useState("");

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


  const selectedTermId =
    termInput ||
    String(terms[0]?._id ?? "");

  const selectedTerm =
    terms.find(
      (term) =>
        String(term._id) ===
        selectedTermId,
    );


  function clearProtectedData() {
    cachedList.current = null;
    setResult(null);
    setDetail(null);
    setSuccess("");
    setCsrfToken("");
  }


  function rejected(failure) {
    if (failure.status === 401) {
      clearProtectedData();
    }
  }


  // Keep authoritative local updates available when history restores this list.
  useEffect(() => {
    if (result) cachedList.current = { termId, result };
  }, [result, termId]);

  useEffect(() => {
    cancel();
    setDetail(null);
    setMutationError(null);
    setTermInput(initialTerm);
    if (!initialTerm) {
      setResult(null);
      setTermId("");
      return cancel;
    }

    const cached = cachedList.current;
    const listResult = cached?.termId === initialTerm && cached.result.meta.page === historyPage
      ? cached.result : null;
    setResult(listResult);
    setTermId(initialTerm);
    if (!initialOffering && listResult) return cancel;

    run(async (signal) => {
      const [list, offering] = await Promise.all([
        listResult ?? listOfferings({ termId: initialTerm, ...(historyPage > 1 ? { page: historyPage } : {}) }, { signal }),
        initialOffering ? getOffering(initialOffering, initialTerm, { signal }) : null,
      ]);
      return { list, offering };
    }, ({ list, offering }) => {
      cachedList.current = { termId: initialTerm, result: list };
      setResult(list);
      setDetail(offering?.data ?? null);
    }, rejected);
    return cancel;
  }, [initialTerm, initialOffering, historyPage, run, cancel]);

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
    setSuccess("");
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
    setSuccess("");
    setMutationError(null);

    return run(
      (signal) =>
        listOfferings(
          {
            termId: selectedTerm,
            page,
          },
          { signal },
        ),

      (value) => {
        cachedList.current = { termId: selectedTerm, result: value };
        setTermId(selectedTerm);
        setResult(value);
        setDetail(null);
        listUrl(selectedTerm, value.meta.page);
      },

      rejected,
    );
  }


  function submit(event) {
    event.preventDefault();

    if (
      mutating ||
      loading ||
      !selectedTermId
    ) {
      return;
    }

    setResult(null);
    setDetail(null);

    list(selectedTermId);
  }


  function handleTermChange(value) {
    cancel();

    setTermInput(value);

    setResult(null);
    setDetail(null);

    setSuccess("");
    setMutationError(null);
  }


  function select(offeringId) {
    setSuccess("");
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

    setSuccess(
      slotId
        ? "Slot deleted successfully."
        : "Offering deleted successfully.",
    );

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

              page:
                remaining?.meta.page ??
                1,
            },
            { signal },
          ),

        (value) => {
          cachedList.current = { termId, result: value };
          setResult(value);
          listUrl(termId, value.meta.page);
        },

        rejected,
      );
    }
  }


  const term =
    detail?.academicTerm ??
    (result ? terms.find((value) => String(value._id) === termId) : null);


  return (
    <main
      className="course-offerings-workspace space-y-6"
      aria-busy={
        loading || mutating
      }
    >
      {/* Heading */}
      <AdvisorPageHeader
        eyebrow="ADMINISTRATOR PORTAL"
        title="Course Offerings"
        description="View and manage course offerings for each academic term."
        headingRef={heading}
        action={
        <div className="co-header-actions flex flex-wrap gap-2">
        <Button
          render={
            <Link to="/admin/course-offerings" />
          }
          nativeButton={false}
          className="co-primary-action"
        >
          <Plus className="size-4" />

          Create Course Offering
        </Button>
        <Button className="co-duplicate-action" variant="outline" render={<Link to="/admin/course-offerings/duplicate" />} nativeButton={false}>Duplicate Course Offerings</Button>
        </div>
        }
      />


      {/* Academic term selection */}
      <Card className="co-term-panel">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <CalendarDays className="size-5" />

            Academic Term
          </CardTitle>
        </CardHeader>

        <CardContent>
          <div className="co-term-controls">
          {termsStatus ===
          "loading" ? (
            <p
              role="status"
              className="text-sm text-muted-foreground"
            >
              Loading academic terms...
            </p>
          ) : termsStatus ===
            "error" ? (
            <p
              role="alert"
              className="text-sm text-destructive"
            >
              {termsError}
            </p>
          ) : terms.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No academic terms are
              available.
            </p>
          ) : (
            <form
              onSubmit={submit}
              className="flex flex-col gap-3 sm:flex-row sm:items-end"
            >
              <div className="w-full max-w-md space-y-2">
                <label
                  htmlFor="course-offering-term"
                  className="text-sm font-medium"
                >
                  Select Academic Term
                </label>

                <Select
                  value={
                    selectedTermId
                  }
                  onValueChange={
                    handleTermChange
                  }
                  disabled={mutating}
                >
                  <SelectTrigger
                    id="course-offering-term"
                    className="w-full"
                  >
                    <SelectValue>
                      {selectedTerm
                        ? `${selectedTerm.academicYear} · ${selectedTerm.season}`
                        : "Select an academic term"}
                    </SelectValue>
                  </SelectTrigger>

                  <SelectContent>
                    {terms.map(
                      (academicTerm) => (
                        <SelectItem
                          key={
                            academicTerm._id
                          }
                          value={String(
                            academicTerm._id,
                          )}
                        >
                          {
                            academicTerm.academicYear
                          }{" "}
                          ·{" "}
                          {
                            academicTerm.season
                          }
                        </SelectItem>
                      ),
                    )}
                  </SelectContent>
                </Select>
              </div>

              <Button
                type="submit"
                className="co-primary-action"
                disabled={
                  loading ||
                  mutating ||
                  !selectedTermId
                }
              >
                {loading
                  ? "Loading..."
                  : "View Offerings"}
              </Button>
            </form>
          )}
        {term && !loading && (!detail || location.state?.courseOfferingCreated) &&
          !error && !mutationError && result &&
          Number.isInteger(result.meta?.total) && result.meta.total >= 0 && (
          <p className="co-course-total" role="status">
            <strong>{result.meta.total}</strong>
            <span>Courses offered</span>
          </p>
        )}
          </div>
        </CardContent>
      </Card>


      {/* Feedback */}
      {location.state?.courseOfferingCreated && <OfferingFeedback kind="success">Course offering created successfully.</OfferingFeedback>}

      {success && <OfferingFeedback kind="success">{success}</OfferingFeedback>}

      <OfferingError
        error={
          error ??
          mutationError
        }
      />


      {/* Initial / loading state */}
      {!result &&
        !loading &&
        !error &&
        !mutationError && (
          <div className="rounded-lg border border-border p-6 text-center text-sm text-muted-foreground">
            Select an academic term to
            view its published and
            unpublished course offerings.
          </div>
        )}

      {loading && (
        <div
          role="status"
          className="rounded-lg border border-border p-6 text-center text-sm text-muted-foreground"
        >
          Loading course offerings...
        </div>
      )}


      {/* Loaded term context also remains available for empty results. */}
      {term && !loading && (
        <div className="co-term-summary">
        <div className="co-loaded-term" aria-label="Loaded academic term">
          <span>Currently viewing</span>
          <strong>{term.academicYear} &middot; {term.season}</strong>
        </div>

        </div>
      )}

      {/* Offering list */}
      {(!detail || location.state?.courseOfferingCreated) &&
        result &&
        !loading && (
          <CourseOfferingsList
            result={result}
            highlightedId={location.state?.courseOfferingCreated ? location.state.courseOfferingCreatedId ?? initialOffering : null}
            busy={
              loading ||
              mutating
            }
            onSelect={select}
            onPage={(page) =>
              list(
                termId,
                page,
              )
            }
          />
        )}


      {/* Offering details */}
      {detail && (
        <section
          className="co-selected-detail space-y-4"
          aria-label="Selected course offering"
        >
          <div className="co-detail-toolbar flex flex-wrap gap-3">
            <Button
              type="button"
              variant="outline"
              disabled={mutating}
              onClick={returnToList}
            >
              Return to Offering List
            </Button>

            <Button
              type="button"
              variant="outline"
              disabled={
                mutating ||
                loading
              }
              onClick={() =>
                select(detail._id)
              }
            >
              Reload Offering
            </Button>
          </div>


          <CourseOfferingDetails
            offering={detail}
          />


          {!loading && (
            <details className="co-management">
              <summary>Update offering and publication settings</summary>
              <p className="co-management-help">Save eligibility and publication settings separately from changes to an existing teaching slot.</p>
            <OfferingUpdateForm
              key={`${detail._id}:${detail.updatedAt}:${detail.slots.length}`}
              busy={mutating}
              offering={detail}
              csrfToken={
                csrfToken
              }
              setCsrfToken={
                setCsrfToken
              }
              onBusyChange={
                setMutating
              }
              onUnauthorized={(
                failure,
              ) => {
                cancel();

                clearProtectedData();

                setMutationError(
                  failure,
                );
              }}
              onUpdated={(
                updated,
              ) => {
                setDetail(
                  updated,
                );

                setSuccess(
                  "Offering updated successfully.",
                );

                setResult(
                  (previous) =>
                    previous
                      ? {
                          ...previous,

                          data: previous.data.map(
                            (
                              value,
                            ) =>
                              value._id ===
                              updated._id
                                ? updated
                                : value,
                          ),
                        }
                      : previous,
                );
              }}
            />
            </details>
          )}


          {!loading && (
            <OfferingDeleteActions
              key={`delete:${detail._id}:${detail.updatedAt}:${detail.slots.length}`}
              offering={detail}
              csrfToken={
                csrfToken
              }
              busy={mutating}
              onBusyChange={
                setMutating
              }
              onDeleted={
                deleted
              }
              onUnauthorized={(
                failure,
              ) => {
                cancel();

                clearProtectedData();

                setMutationError(
                  failure,
                );
              }}
            />
          )}
        </section>
      )}
    </main>
  );
}
