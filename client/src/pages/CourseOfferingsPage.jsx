import { OfferingFeedback } from '@/features/course-offerings/OfferingFeedback';
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import {
  CalendarDays,
  GraduationCap,
  Plus,
} from "lucide-react";

import { Button } from "@/components/ui/button";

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

  const [searchParams] = useSearchParams();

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


  useEffect(() => {
    if (!initialTerm) {
      return undefined;
    }

    run(
      async (signal) => {
        const [list, offering] =
          await Promise.all([
            listOfferings(
              {
                termId: initialTerm,
              },
              { signal },
            ),

            initialOffering
              ? getOffering(
                  initialOffering,
                  initialTerm,
                  { signal },
                )
              : null,
          ]);

        return {
          list,
          offering,
        };
      },

      ({ list, offering }) => {
        setTermId(initialTerm);
        setResult(list);

        setDetail(
          offering?.data ?? null,
        );
      },

      (failure) => {
        if (failure.status === 401) {
          setResult(null);
          setDetail(null);
          setSuccess("");
          setCsrfToken("");
        }
      },
    );

    return cancel;
  }, [
    initialTerm,
    initialOffering,
    run,
    cancel,
  ]);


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
        setTermId(selectedTerm);
        setResult(value);
        setDetail(null);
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

    run(
      (signal) =>
        getOffering(
          offeringId,
          termId,
          { signal },
        ),

      (value) =>
        setDetail(value.data),

      rejected,
    );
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

        setResult,

        rejected,
      );
    }
  }


  const term =
    detail?.academicTerm ??
    result?.data[0]?.academicTerm;


  return (
    <main
      className="mx-auto max-w-6xl space-y-6 p-4 text-foreground sm:p-6 lg:p-8"
      aria-busy={
        loading || mutating
      }
    >
      {/* Heading */}
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-lg bg-muted">
            <GraduationCap className="size-5" />
          </div>

          <div>
            <h1
              ref={heading}
              tabIndex={-1}
              className="text-3xl font-semibold tracking-tight focus-visible:outline-2 focus-visible:outline-ring"
            >
              Course Offerings
            </h1>

            <p className="text-sm text-muted-foreground">
              View and manage course
              offerings for each academic
              term.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
        <Button
          render={
            <Link to="/admin/course-offerings" />
          }
          nativeButton={false}
        >
          <Plus className="size-4" />

          Create Course Offering
        </Button>
        <Button variant="outline" render={<Link to="/admin/course-offerings/duplicate" />} nativeButton={false}>Duplicate Course Offerings</Button>
        </div>
      </header>


      {/* Academic term selection */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <CalendarDays className="size-5" />

            Academic Term
          </CardTitle>
        </CardHeader>

        <CardContent>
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


      {/* Selected term summary */}
      {term &&
        !detail &&
        !loading && (
          <Card>
            <CardContent className="p-4">
              <p className="text-sm text-muted-foreground">
                Currently viewing
              </p>

              <p className="font-medium">
                {term.academicYear} ·{" "}
                {term.season}
              </p>
            </CardContent>
          </Card>
        )}


      {/* Offering list */}
      {(!detail || location.state?.courseOfferingCreated) &&
        result &&
        !loading && (
          <CourseOfferingsList
            result={result}
            highlightedId={location.state?.courseOfferingCreated ? initialOffering : null}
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
          className="space-y-4"
          aria-label="Selected course offering"
        >
          <div className="flex flex-wrap gap-3">
            <Button
              type="button"
              variant="outline"
              disabled={mutating}
              onClick={() => {
                cancel();
                setDetail(null);
                setSuccess("");
              }}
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
