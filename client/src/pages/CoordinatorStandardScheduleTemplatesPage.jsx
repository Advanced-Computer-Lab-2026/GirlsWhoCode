import { useEffect, useState } from "react";

import {
  createStandardScheduleTemplate,
  getStandardScheduleTemplates,
  updateStandardScheduleTemplate,
  updateStandardScheduleTemplatePublication,
} from "@/api/standardScheduleTemplates";

import { getCourseOfferings } from "@/api/courseOfferings";

import StandardScheduleTemplatesTable from "@/features/standard-schedule-templates/StandardScheduleTemplatesTable";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const emptyForm = {
  major: "",
  semester: "",
  studyGroupNumber: "",
  courseAssignments: [],
};

export default function CoordinatorStandardScheduleTemplatesPage() {
  const [termId, setTermId] = useState("");
  const [templates, setTemplates] = useState([]);
  const [offerings, setOfferings] = useState([]);

  const [form, setForm] = useState(emptyForm);
  const [editingTemplate, setEditingTemplate] = useState(null);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [updatingPublicationId, setUpdatingPublicationId] =
    useState(null);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    if (!termId) return;

    const controller = new AbortController();

    async function loadData() {
      try {
        setLoading(true);
        setError("");

        const [templatesResult, offeringsResult] =
          await Promise.all([
            getStandardScheduleTemplates(
              termId,
              1,
              20,
              { signal: controller.signal },
            ),

            getCourseOfferings(
              termId,
              1,
              100,
              { signal: controller.signal },
            ),
          ]);

        setTemplates(templatesResult.data ?? []);
        setOfferings(offeringsResult.data ?? []);
      } catch (err) {
        if (err.name === "CanceledError") return;

        setError(
          err?.response?.data?.error?.message ??
            "Failed to load standard schedule template data.",
        );
      } finally {
        setLoading(false);
      }
    }

    loadData();

    return () => controller.abort();
  }, [termId]);

  function handleTermChange(event) {
    const value = event.target.value;

    setTermId(value);

    if (!value) {
      setTemplates([]);
      setOfferings([]);
    }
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
            assignment.courseOfferingId === offering._id,
        );

      if (alreadySelected) {
        return {
          ...current,
          courseAssignments:
            current.courseAssignments.filter(
              (assignment) =>
                assignment.courseOfferingId !== offering._id,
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

  function handleSlotToggle(offeringId, slotId) {
    setForm((current) => ({
      ...current,

      courseAssignments:
        current.courseAssignments.map((assignment) => {
          if (
            assignment.courseOfferingId !== offeringId
          ) {
            return assignment;
          }

          const slotAlreadySelected =
            assignment.assignedSlotIds.includes(slotId);

          return {
            ...assignment,

            assignedSlotIds: slotAlreadySelected
              ? assignment.assignedSlotIds.filter(
                  (id) => id !== slotId,
                )
              : [
                  ...assignment.assignedSlotIds,
                  slotId,
                ],
          };
        }),
    }));
  }

  function handleEdit(template) {
    setEditingTemplate(template);

    setForm({
      major: template.major ?? "",
      semester: String(template.semester ?? ""),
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
                (slotId) => slotId?._id ?? slotId,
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

  async function handleTogglePublication(template) {
    const nextStatus =
      template.publicationStatus === "PUBLISHED"
        ? "DRAFT"
        : "PUBLISHED";

    try {
      setUpdatingPublicationId(template._id);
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
    } catch (err) {
      setError(
        err?.response?.data?.error?.message ??
          "Failed to update template publication status.",
      );
    } finally {
      setUpdatingPublicationId(null);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (!termId) {
      setError("Academic term ID is required.");
      return;
    }

    const invalidAssignment =
      form.courseAssignments.some(
        (assignment) =>
          assignment.assignedSlotIds.length === 0,
      );

    if (invalidAssignment) {
      setError(
        "Every selected course offering must have at least one selected slot.",
      );
      return;
    }

    const payload = {
      major: form.major.trim(),
      semester: Number(form.semester),
      studyGroupNumber: Number(
        form.studyGroupNumber,
      ),
      courseAssignments: form.courseAssignments,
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
            template._id === editingTemplate._id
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
            academicTermId: termId,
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
    } catch (err) {
      setError(
        err?.response?.data?.error?.message ??
          "Failed to save standard schedule template.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-semibold">
          Standard Schedule Templates
        </h1>

        <p className="mt-1 text-sm text-muted-foreground">
          Create and update standard schedule templates for
          Normal Students.
        </p>
      </div>

      <div className="space-y-2">
        <label
          htmlFor="termId"
          className="text-sm font-medium"
        >
          Academic Term ID
        </label>

        <input
          id="termId"
          type="text"
          value={termId}
          onChange={handleTermChange}
          placeholder="Enter academic term ID"
          className="w-full rounded-md border bg-background px-3 py-2 text-sm"
        />
      </div>

      {error && (
        <div className="rounded-md border border-destructive p-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {success && (
        <div className="rounded-md border p-3 text-sm">
          {success}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>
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
                  className="w-full rounded-md border bg-background px-3 py-2 text-sm"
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
                  className="w-full rounded-md border bg-background px-3 py-2 text-sm"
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
                  value={form.studyGroupNumber}
                  onChange={handleChange}
                  className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                  required
                />
              </div>
            </div>

            <div className="space-y-3">
              <h3 className="font-medium">
                Course Offerings and Slots
              </h3>

              {!termId ? (
                <p className="text-sm text-muted-foreground">
                  Enter an academic term ID first.
                </p>
              ) : offerings.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No course offerings found for this term.
                </p>
              ) : (
                <div className="space-y-4">
                  {offerings.map((offering) => {
                    const assignment =
                      form.courseAssignments.find(
                        (item) =>
                          item.courseOfferingId ===
                          offering._id,
                      );

                    const selected = Boolean(assignment);

                    return (
                      <div
                        key={offering._id}
                        className="rounded-md border p-4"
                      >
                        <label className="flex items-center gap-2 font-medium">
                          <input
                            type="checkbox"
                            checked={selected}
                            onChange={() =>
                              handleOfferingToggle(
                                offering,
                              )
                            }
                          />

                          <span>
                            {offering.courseId
                              ?.courseCode ?? "—"}{" "}
                            —{" "}
                            {offering.courseId?.name ??
                              "Unknown course"}
                          </span>
                        </label>

                        {selected && (
                          <div className="mt-4 space-y-2 pl-6">
                            {offering.slots?.length ? (
                              offering.slots.map(
                                (slot) => (
                                  <label
                                    key={slot._id}
                                    className="flex items-center gap-2 text-sm"
                                  >
                                    <input
                                      type="checkbox"
                                      checked={
                                        assignment.assignedSlotIds.includes(
                                          slot._id,
                                        )
                                      }
                                      onChange={() =>
                                        handleSlotToggle(
                                          offering._id,
                                          slot._id,
                                        )
                                      }
                                    />

                                    <span>
                                      {slot.type} - Group{" "}
                                      {slot.groupNumber} - Day{" "}
                                      {slot.day} -{" "}
                                      {slot.startTime} to{" "}
                                      {slot.endTime} -{" "}
                                      {slot.room}
                                    </span>
                                  </label>
                                ),
                              )
                            ) : (
                              <p className="text-sm text-muted-foreground">
                                No slots available for this offering.
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex gap-2">
              <Button
                type="submit"
                disabled={saving || !termId}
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
                  onClick={handleCancelEdit}
                  disabled={saving}
                >
                  Cancel
                </Button>
              )}
            </div>
          </form>
        </CardContent>
      </Card>

      {!termId ? (
        <div className="rounded-md border p-6 text-center text-sm text-muted-foreground">
          Enter an academic term ID to view its standard
          schedule templates.
        </div>
      ) : loading ? (
        <div className="rounded-md border p-6 text-center text-sm text-muted-foreground">
          Loading standard schedule templates...
        </div>
      ) : (
        <StandardScheduleTemplatesTable
          templates={templates}
          onEdit={handleEdit}
          onTogglePublication={handleTogglePublication}
          updatingPublicationId={updatingPublicationId}
        />
      )}
    </div>
  );
}