import { useEffect, useState } from "react";
import {
  CalendarDays,
  Layers3,
  BookOpen,
} from "lucide-react";

import {
  createStandardScheduleTemplate,
  getStandardScheduleTemplates,
  updateStandardScheduleTemplate,
  updateStandardScheduleTemplatePublication,
} from "@/api/standardScheduleTemplates";

import { getCourseOfferings } from "@/api/courseOfferings";

import StandardScheduleTemplatesTable from "@/features/standard-schedule-templates/StandardScheduleTemplatesTable";
import { useAcademicTerms } from "@/features/student-scheduling/useAcademicTerms.js";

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


const emptyForm = {
  major: "",
  semester: "",
  studyGroupNumber: "",
  courseAssignments: [],
};


function getErrorMessage(error, fallback) {
  return (
    error?.response?.data?.error?.message ??
    error?.message ??
    fallback
  );
}


export default function CoordinatorStandardScheduleTemplatesPage() {
  const {
    status: termsStatus,
    terms,
    error: termsError,
  } = useAcademicTerms();

  const [termId, setTermId] = useState("");

  const [templates, setTemplates] = useState([]);
  const [offerings, setOfferings] = useState([]);

  const [form, setForm] = useState(emptyForm);
  const [editingTemplate, setEditingTemplate] =
    useState(null);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [
    updatingPublicationId,
    setUpdatingPublicationId,
  ] = useState(null);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");


  const selectedTermId =
    termId || String(terms[0]?._id ?? "");

  const selectedTerm = terms.find(
    (term) =>
      String(term._id) === selectedTermId,
  );


  useEffect(() => {
    if (!selectedTermId) {
      return undefined;
    }

    const controller = new AbortController();

    async function loadData() {
      try {
        setLoading(true);
        setError("");

        const [
          templatesResult,
          offeringsResult,
        ] = await Promise.all([
          getStandardScheduleTemplates(
            selectedTermId,
            1,
            20,
            {
              signal: controller.signal,
            },
          ),

          getCourseOfferings(
            selectedTermId,
            1,
            100,
            {
              signal: controller.signal,
            },
          ),
        ]);

        if (controller.signal.aborted) {
          return;
        }

        setTemplates(
          templatesResult.data ?? [],
        );

        setOfferings(
          offeringsResult.data ?? [],
        );
      } catch (requestError) {
        if (
          controller.signal.aborted ||
          requestError?.name === "CanceledError"
        ) {
          return;
        }

        setTemplates([]);
        setOfferings([]);

        setError(
          getErrorMessage(
            requestError,
            "Failed to load standard schedule template data.",
          ),
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadData();

    return () => controller.abort();
  }, [selectedTermId]);


  function handleTermChange(value) {
    setTermId(value);

    setEditingTemplate(null);
    setForm(emptyForm);

    setTemplates([]);
    setOfferings([]);

    setError("");
    setSuccess("");
  }


  function handleChange(event) {
    const { name, value } = event.target;

    setForm((current) => ({
      ...current,
      [name]: value,
    }));
  }


  function handleOfferingToggle(offering) {
    setForm((current) => {
      const alreadySelected =
        current.courseAssignments.some(
          (assignment) =>
            assignment.courseOfferingId ===
            offering._id,
        );

      if (alreadySelected) {
        return {
          ...current,

          courseAssignments:
            current.courseAssignments.filter(
              (assignment) =>
                assignment.courseOfferingId !==
                offering._id,
            ),
        };
      }

      return {
        ...current,

        courseAssignments: [
          ...current.courseAssignments,

          {
            courseOfferingId: offering._id,
            assignedSlotIds: [],
          },
        ],
      };
    });
  }


  function handleSlotToggle(
    offeringId,
    slotId,
  ) {
    setForm((current) => ({
      ...current,

      courseAssignments:
        current.courseAssignments.map(
          (assignment) => {
            if (
              assignment.courseOfferingId !==
              offeringId
            ) {
              return assignment;
            }

            const slotAlreadySelected =
              assignment.assignedSlotIds.includes(
                slotId,
              );

            return {
              ...assignment,

              assignedSlotIds:
                slotAlreadySelected
                  ? assignment.assignedSlotIds.filter(
                      (id) => id !== slotId,
                    )
                  : [
                      ...assignment.assignedSlotIds,
                      slotId,
                    ],
            };
          },
        ),
    }));
  }


  function handleEdit(template) {
    setEditingTemplate(template);

    setForm({
      major: template.major ?? "",

      semester: String(
        template.semester ?? "",
      ),

      studyGroupNumber: String(
        template.studyGroupNumber ?? "",
      ),

      courseAssignments:
        template.courseAssignments?.map(
          (assignment) => ({
            courseOfferingId:
              assignment.courseOfferingId?._id ??
              assignment.courseOfferingId,

            assignedSlotIds:
              assignment.assignedSlotIds?.map(
                (slotId) =>
                  slotId?._id ?? slotId,
              ) ?? [],
          }),
        ) ?? [],
    });

    setSuccess("");
    setError("");
  }


  function handleCancelEdit() {
    setEditingTemplate(null);
    setForm(emptyForm);
    setError("");
    setSuccess("");
  }


  async function handleTogglePublication(
    template,
  ) {
    const nextStatus =
      template.publicationStatus ===
      "PUBLISHED"
        ? "DRAFT"
        : "PUBLISHED";

    try {
      setUpdatingPublicationId(
        template._id,
      );

      setError("");
      setSuccess("");

      const result =
        await updateStandardScheduleTemplatePublication(
          template._id,
          nextStatus,
        );

      setTemplates((current) =>
        current.map((item) =>
          item._id === template._id
            ? result.data
            : item,
        ),
      );

      setSuccess(
        nextStatus === "PUBLISHED"
          ? "Standard schedule template published successfully."
          : "Standard schedule template returned to draft successfully.",
      );
    } catch (requestError) {
      setError(
        getErrorMessage(
          requestError,
          "Failed to update template publication status.",
        ),
      );
    } finally {
      setUpdatingPublicationId(null);
    }
  }


  async function handleSubmit(event) {
    event.preventDefault();

    if (!selectedTermId) {
      setError(
        "Please select an academic term.",
      );

      return;
    }

    const invalidAssignment =
      form.courseAssignments.some(
        (assignment) =>
          assignment.assignedSlotIds
            .length === 0,
      );

    if (invalidAssignment) {
      setError(
        "Every selected course offering must have at least one selected slot.",
      );

      return;
    }

    const payload = {
      major: form.major.trim(),

      semester: Number(
        form.semester,
      ),

      studyGroupNumber: Number(
        form.studyGroupNumber,
      ),

      courseAssignments:
        form.courseAssignments,
    };

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      if (editingTemplate) {
        const result =
          await updateStandardScheduleTemplate(
            editingTemplate._id,
            payload,
          );

        setTemplates((current) =>
          current.map((template) =>
            template._id ===
            editingTemplate._id
              ? result.data
              : template,
          ),
        );

        setSuccess(
          "Standard schedule template updated successfully.",
        );
      } else {
        const result =
          await createStandardScheduleTemplate({
            academicTermId:
              selectedTermId,

            ...payload,
          });

        setTemplates((current) => [
          ...current,
          result.data,
        ]);

        setSuccess(
          "Standard schedule template created successfully.",
        );
      }

      setEditingTemplate(null);
      setForm(emptyForm);
    } catch (requestError) {
      setError(
        getErrorMessage(
          requestError,
          "Failed to save standard schedule template.",
        ),
      );
    } finally {
      setSaving(false);
    }
  }


  return (
    <main className="mx-auto max-w-6xl space-y-6 p-4 text-foreground sm:p-6 lg:p-8">
      {/* Page heading */}
      <header className="space-y-2">
        <div className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-lg bg-muted">
            <CalendarDays className="size-5" />
          </div>

          <div>
            <h1 className="text-3xl font-semibold tracking-tight">
              Standard Schedule Templates
            </h1>

            <p className="text-sm text-muted-foreground">
              Create, edit, and publish
              reusable schedules for Normal
              Students.
            </p>
          </div>
        </div>
      </header>


      {/* Academic term */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <CalendarDays className="size-5" />
            Academic Term
          </CardTitle>
        </CardHeader>

        <CardContent>
          {termsStatus === "loading" ? (
            <p
              role="status"
              className="text-sm text-muted-foreground"
            >
              Loading academic terms...
            </p>
          ) : termsStatus === "error" ? (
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
            <div className="max-w-md space-y-2">
              <label
                htmlFor="template-term"
                className="text-sm font-medium"
              >
                Select Academic Term
              </label>

              <Select
                value={selectedTermId}
                onValueChange={
                  handleTermChange
                }
              >
                <SelectTrigger
                  id="template-term"
                  className="w-full"
                >
                  <SelectValue>
                    {selectedTerm
                      ? `${selectedTerm.academicYear} · ${selectedTerm.season}`
                      : "Select an academic term"}
                  </SelectValue>
                </SelectTrigger>

                <SelectContent>
                  {terms.map((term) => (
                    <SelectItem
                      key={term._id}
                      value={String(
                        term._id,
                      )}
                    >
                      {term.academicYear} ·{" "}
                      {term.season}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </CardContent>
      </Card>


      {/* Feedback */}
      {error && (
        <div
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive"
        >
          {error}
        </div>
      )}

      {success && (
        <div
          role="status"
          className="rounded-lg border border-border bg-card p-4 text-sm"
        >
          {success}
        </div>
      )}


      {/* Create / Edit */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Layers3 className="size-5" />

            {editingTemplate
              ? "Edit Standard Schedule Template"
              : "Create Standard Schedule Template"}
          </CardTitle>
        </CardHeader>

        <CardContent>
          <form
            onSubmit={handleSubmit}
            className="space-y-6"
          >
            <div className="grid gap-4 md:grid-cols-3">
              <div className="space-y-2">
                <label
                  htmlFor="major"
                  className="text-sm font-medium"
                >
                  Major
                </label>

                <input
                  id="major"
                  name="major"
                  type="text"
                  value={form.major}
                  onChange={handleChange}
                  placeholder="Example: CS"
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50"
                  required
                />
              </div>


              <div className="space-y-2">
                <label
                  htmlFor="semester"
                  className="text-sm font-medium"
                >
                  Semester
                </label>

                <input
                  id="semester"
                  name="semester"
                  type="number"
                  min="1"
                  value={form.semester}
                  onChange={handleChange}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50"
                  required
                />
              </div>


              <div className="space-y-2">
                <label
                  htmlFor="studyGroupNumber"
                  className="text-sm font-medium"
                >
                  Study Group
                </label>

                <input
                  id="studyGroupNumber"
                  name="studyGroupNumber"
                  type="number"
                  min="1"
                  value={
                    form.studyGroupNumber
                  }
                  onChange={handleChange}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50"
                  required
                />
              </div>
            </div>


            {/* Course offerings */}
            <section className="space-y-4">
              <div>
                <h3 className="flex items-center gap-2 font-medium">
                  <BookOpen className="size-4" />
                  Course Offerings and Slots
                </h3>

                <p className="mt-1 text-sm text-muted-foreground">
                  Select the courses and exact
                  lecture, tutorial, and lab
                  slots that belong to this
                  standard schedule.
                </p>
              </div>


              {!selectedTermId ? (
                <div className="rounded-lg border border-border p-5 text-sm text-muted-foreground">
                  Select an academic term
                  first.
                </div>
              ) : loading ? (
                <div
                  role="status"
                  className="rounded-lg border border-border p-5 text-sm text-muted-foreground"
                >
                  Loading course offerings...
                </div>
              ) : offerings.length === 0 ? (
                <div className="rounded-lg border border-border p-5 text-sm text-muted-foreground">
                  No course offerings were
                  found for this academic
                  term.
                </div>
              ) : (
                <div className="space-y-4">
                  {offerings.map(
                    (offering) => {
                      const assignment =
                        form.courseAssignments.find(
                          (item) =>
                            item.courseOfferingId ===
                            offering._id,
                        );

                      const selected =
                        Boolean(
                          assignment,
                        );

                      return (
                        <div
                          key={offering._id}
                          className="rounded-lg border border-border bg-card p-4"
                        >
                          <label className="flex cursor-pointer items-start gap-3">
                            <input
                              type="checkbox"
                              checked={
                                selected
                              }
                              onChange={() =>
                                handleOfferingToggle(
                                  offering,
                                )
                              }
                              className="mt-1 size-4 accent-foreground"
                            />

                            <div>
                              <p className="font-medium">
                                {offering
                                  .courseId
                                  ?.courseCode ??
                                  "—"}{" "}
                                —{" "}
                                {offering
                                  .courseId
                                  ?.name ??
                                  "Unknown course"}
                              </p>

                              <p className="text-sm text-muted-foreground">
                                {offering.isPublished
                                  ? "Published offering"
                                  : "Unpublished offering"}
                              </p>
                            </div>
                          </label>


                          {selected && (
                            <div className="mt-4 space-y-2 border-t border-border pt-4 pl-7">
                              {offering
                                .slots
                                ?.length ? (
                                offering.slots.map(
                                  (
                                    slot,
                                  ) => (
                                    <label
                                      key={
                                        slot._id
                                      }
                                      className="flex cursor-pointer items-start gap-3 rounded-md p-2 hover:bg-muted"
                                    >
                                      <input
                                        type="checkbox"
                                        checked={assignment.assignedSlotIds.includes(
                                          slot._id,
                                        )}
                                        onChange={() =>
                                          handleSlotToggle(
                                            offering._id,
                                            slot._id,
                                          )
                                        }
                                        className="mt-1 size-4 accent-foreground"
                                      />

                                      <div className="text-sm">
                                        <p className="font-medium">
                                          {
                                            slot.type
                                          }{" "}
                                          · Group{" "}
                                          {
                                            slot.groupNumber
                                          }
                                        </p>

                                        <p className="text-muted-foreground">
                                          Day{" "}
                                          {
                                            slot.day
                                          }{" "}
                                          ·{" "}
                                          {
                                            slot.startTime
                                          }{" "}
                                          –{" "}
                                          {
                                            slot.endTime
                                          }{" "}
                                          ·{" "}
                                          {
                                            slot.room
                                          }
                                        </p>
                                      </div>
                                    </label>
                                  ),
                                )
                              ) : (
                                <p className="text-sm text-muted-foreground">
                                  No slots are
                                  available for
                                  this offering.
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    },
                  )}
                </div>
              )}
            </section>


            <div className="flex flex-wrap gap-2">
              <Button
                type="submit"
                disabled={
                  saving ||
                  !selectedTermId
                }
              >
                {saving
                  ? "Saving..."
                  : editingTemplate
                    ? "Update Template"
                    : "Create Template"}
              </Button>

              {editingTemplate && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={
                    handleCancelEdit
                  }
                  disabled={saving}
                >
                  Cancel
                </Button>
              )}
            </div>
          </form>
        </CardContent>
      </Card>


      {/* Existing templates */}
      <section className="space-y-3">
        <div>
          <h2 className="text-xl font-semibold">
            Existing Templates
          </h2>

          <p className="text-sm text-muted-foreground">
            Review, edit, publish, or return
            templates to draft.
          </p>
        </div>

        {!selectedTermId ? (
          <div className="rounded-lg border border-border p-6 text-center text-sm text-muted-foreground">
            Select an academic term to view
            its standard schedule templates.
          </div>
        ) : loading ? (
          <div
            role="status"
            className="rounded-lg border border-border p-6 text-center text-sm text-muted-foreground"
          >
            Loading standard schedule
            templates...
          </div>
        ) : (
          <StandardScheduleTemplatesTable
            templates={templates}
            onEdit={handleEdit}
            onTogglePublication={
              handleTogglePublication
            }
            updatingPublicationId={
              updatingPublicationId
            }
          />
        )}
      </section>
    </main>
  );
}