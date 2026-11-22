import { useEffect, useRef, useState } from "react";
import { BookOpen, CalendarDays, Plus } from "lucide-react";
import { toast } from "sonner";
import {
  createStandardScheduleTemplate,
  getStandardScheduleTemplates,
  updateStandardScheduleTemplate,
  updateStandardScheduleTemplatePublication,
} from "@/api/standardScheduleTemplates";

import { getCourseOfferings } from "@/api/courseOfferings";
import { weekdayLabel } from "@/lib/weekdays";

import StandardScheduleTemplatesTable from "@/features/standard-schedule-templates/StandardScheduleTemplatesTable";
import MasterDetailLayout from "@/components/shared/MasterDetailLayout.jsx";
import StandardScheduleTemplateDetailsPanel from "@/features/standard-schedule-templates/StandardScheduleTemplateDetailsPanel.jsx";
import SelectedTemplateCourses from "@/features/standard-schedule-templates/SelectedTemplateCourses";
import { useAcademicTerms } from "@/features/student-scheduling/useAcademicTerms.js";

import AdvisorPageHeader from "@/components/advising/AdvisorPageHeader";
import FilterResetEmptyState from "@/components/shared/FilterResetEmptyState";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DirectoryResultsSkeleton } from "@/features/advising-directory/DirectorySkeletons";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";


const templateColumns = ["Major", "Semester", "Study Group", "Status", "Courses"];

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

  const [editorOpen, setEditorOpen] = useState(false);
  const [selectedTemplateId, setSelectedTemplateId] = useState(null);
  const editorTitle = useRef(null);
  const createButton = useRef(null);
  const termTrigger = useRef(null);
  const returnFocus = useRef(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [
    updatingPublicationId,
    setUpdatingPublicationId,
  ] = useState(null);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Reuse the application's existing Sonner toaster for success feedback.
  // The toast is rendered outside the page layout, so the cards do not shift.
  useEffect(() => {
    if (!success) return;

    toast.success(success, {
      position: "top-right",
      duration: 5000,
      closeButton: true,
      className: "acl-template-success-toast",
    });

    setSuccess("");
  }, [success]);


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


  useEffect(() => {
    if (editorOpen) {
      editorTitle.current?.focus();
    } else if (returnFocus.current) {
      createButton.current?.focus();
      returnFocus.current = false;
    }
  }, [editorOpen]);

  function handleTermChange(value) {
    if (value === selectedTermId) return;

    setLoading(true);
    setSelectedTemplateId(null);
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


  function openEditor() {
    setError("");
    setSuccess("");
    returnFocus.current = true;
    setEditorOpen(true);
  }

  function handleEdit(template) {
    openEditor();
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
  }


  function closeEditor() {
    setEditorOpen(false);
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

      setEditorOpen(false);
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


  const termLabel = selectedTerm && `${selectedTerm.academicYear} · ${selectedTerm.season}`;
  const changingPublication = updatingPublicationId !== null;
  const loadingList = termsStatus === "loading" || Boolean(selectedTermId && loading);
  const editorLabel = editingTemplate ? "Edit Template" : "Create Template";
  const selectedTemplate = (templates ?? []).find(
    (item) => String(item._id) === selectedTemplateId,
  ) ?? null;

  return (
    <div className="schedule-templates-page">
      {editorOpen ? (
        <div className="schedule-templates-editor-header">
          <nav className="schedule-templates-breadcrumb" aria-label="Breadcrumb">
            <button type="button" onClick={closeEditor} disabled={saving}>Standard Schedule Templates</button>
            <span aria-hidden="true">/</span>
            <span aria-current="page">{editorLabel}</span>
          </nav>
          <AdvisorPageHeader
            eyebrow=""
            title={editorLabel}
            description={termLabel ?? ""}
            headingRef={editorTitle}
          />
        </div>
      ) : (
        <>
          <AdvisorPageHeader
            eyebrow=""
            title="Standard Schedule Templates"
            description="Manage reusable schedules for Normal Students."
            action={
              <Button
                ref={createButton}
                type="button"
                size="lg"
                className="schedule-templates-primary schedule-templates-create"
                onClick={openEditor}
                disabled={!selectedTermId || loadingList || changingPublication}
              >
                <Plus className="size-5" aria-hidden="true" />
                Create Template
              </Button>
            }
          />
          {terms.length > 0 && (
            <div className="schedule-templates-toolbar">
              <label htmlFor="template-term">Academic Term</label>
              <Select
                value={selectedTermId}
                onValueChange={handleTermChange}
                disabled={changingPublication}
              >
                <SelectTrigger id="template-term" ref={termTrigger}>
                  <SelectValue>{termLabel}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {terms.map((term) => (
                    <SelectItem key={term._id} value={String(term._id)}>
                      {term.academicYear} · {term.season}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </>
      )}

      {!editorOpen && (error || termsError) && (
        <p role="alert" className="schedule-templates-message text-destructive">
          {termsError || error}
        </p>
      )}

      {editorOpen ? (
        <form onSubmit={handleSubmit} className="schedule-templates-editor">
          <div className="schedule-templates-fields">
            <div className="space-y-2">
              <label
                htmlFor="major"
                className="text-sm font-medium"
              >
                Major
              </label>

              <Input
                id="major"
                name="major"
                type="text"
                value={form.major}
                onChange={handleChange}
                placeholder="Example: CS"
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

              <Input
                id="semester"
                name="semester"
                type="number"
                min="1"
                value={form.semester}
                onChange={handleChange}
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

              <Input
                id="studyGroupNumber"
                name="studyGroupNumber"
                type="number"
                min="1"
                value={
                  form.studyGroupNumber
                }
                onChange={handleChange}
                required
              />
            </div>
          </div>


          <div className="schedule-templates-workspace">
            <section className="schedule-templates-offerings">
              <div>
                <h2 className="flex items-center gap-2 font-medium">
                  <BookOpen className="size-4" aria-hidden="true" />
                  Course Offerings and Slots
                </h2>

                <p className="mt-1 text-sm text-muted-foreground">
                  Select the courses and exact
                  lecture, tutorial, and lab
                  slots that belong to this
                  standard schedule.
                </p>
              </div>


              {offerings.length === 0 ? (
                <p className="schedule-templates-message text-muted-foreground">
                  No course offerings were found for this term. You can save the template and add courses later.
                </p>
              ) : (
                <div className="schedule-templates-offering-list">
                  {offerings.map((offering) => {
                    const assignment = form.courseAssignments.find(
                      (item) => item.courseOfferingId === offering._id,
                    );

                    return (
                      <div key={offering._id} className="schedule-templates-offering">
                        <label className="flex cursor-pointer items-start gap-3">
                          <input
                            type="checkbox"
                            checked={Boolean(assignment)}
                            onChange={() => handleOfferingToggle(offering)}
                            className="mt-1 size-4 accent-foreground"
                          />
                          <div>
                            <p className="font-medium">
                              {offering.courseId?.courseCode ?? "—"} · {offering.courseId?.name ?? "Unknown course"}
                            </p>
                            <p className="text-sm text-muted-foreground">
                              {offering.isPublished ? "Published offering" : "Unpublished offering"}
                            </p>
                          </div>
                        </label>

                        {assignment && (
                          <div className="schedule-templates-slots">
                            {offering.slots?.length ? (
                              offering.slots.map((slot) => (
                                <label
                                  key={slot._id}
                                  className="flex cursor-pointer items-start gap-3 rounded-md p-2 hover:bg-muted"
                                >
                                  <input
                                    type="checkbox"
                                    checked={assignment.assignedSlotIds.includes(slot._id)}
                                    onChange={() => handleSlotToggle(offering._id, slot._id)}
                                    className="mt-1 size-4 accent-foreground"
                                  />
                                  <div className="text-sm">
                                    <p className="font-medium">{slot.type} · Group {slot.groupNumber}</p>
                                    <p className="text-muted-foreground">
                                      {weekdayLabel(slot.day)} · {slot.startTime} – {slot.endTime} · {slot.room}
                                    </p>
                                  </div>
                                </label>
                              ))
                            ) : (
                              <p className="p-2 text-sm text-muted-foreground">
                                No slots are available for this offering.
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
            <SelectedTemplateCourses assignments={form.courseAssignments} offerings={offerings} />
          </div>

          <div className="schedule-templates-footer">
            {error && <p role="alert" className="schedule-templates-save-error text-sm text-destructive">{error}</p>}
            <div className="schedule-templates-footer-actions">
              <Button type="button" variant="outline" onClick={closeEditor} disabled={saving}>
                Cancel
              </Button>
              <Button type="submit" className="schedule-templates-primary" disabled={saving}>
                {saving ? "Saving…" : "Save Template"}
              </Button>
            </div>
          </div>
        </form>
      ) : loadingList ? (
        <MasterDetailLayout
          className="schedule-templates-master-detail"
          master={
            <DirectoryResultsSkeleton
              rows={5}
              columns={templateColumns}
              loadingLabel="Loading standard schedule templates"
              showPagination={false}
            />
          }
          detail={<StandardScheduleTemplateDetailsPanel loading />}
        />
      ) : templates.length > 0 ? (
        <MasterDetailLayout
          className="schedule-templates-master-detail"
          master={
            <section className={`guc-directory-results acl-directory-sheet schedule-templates-results${templates.length >= 6 ? " schedule-templates-results--spread" : ""}`} aria-label="Standard schedule template results">
              <StandardScheduleTemplatesTable
                templates={templates}
                selectedTemplateId={selectedTemplateId}
                onSelect={(template) => setSelectedTemplateId(String(template._id))}
              />
              <div className="schedule-templates-results-footer">
                <span>Showing <strong>{templates.length}</strong> {templates.length === 1 ? "template" : "templates"}</span>
              </div>
            </section>
          }
          detail={
            <StandardScheduleTemplateDetailsPanel
              template={selectedTemplate}
              offerings={offerings}
              academicTerm={selectedTerm}
              updatingPublicationId={updatingPublicationId}
              onEdit={handleEdit}
              onTogglePublication={handleTogglePublication}
              onClose={() => setSelectedTemplateId(null)}
            />
          }
        />
      ) : !error && !termsError ? (
        <FilterResetEmptyState
          className="schedule-templates-empty"
          title={selectedTermId ? "No templates for this term" : "No academic terms available"}
          description={selectedTermId
            ? "Create a template for this term or select another academic term."
            : "An academic term is required before you can create a template."}
          icon={CalendarDays}
          onReset={termId && termId !== String(terms[0]?._id)
            ? () => {
                handleTermChange(String(terms[0]._id));
                termTrigger.current?.focus();
              }
            : undefined}
        />
      ) : null}
    </div>
  );
}
