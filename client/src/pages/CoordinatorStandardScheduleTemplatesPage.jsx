import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, BookOpen, CalendarDays, Check, CheckCircle2, Plus } from "lucide-react";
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

import AcademicTermSelect from "@/components/ui/AcademicTermSelect.jsx";
import { useAuth } from "@/context/useAuth.js";
import { loadAssignmentTemplates } from "@/features/student-group-assignment/assignmentApi.js";
import { assignmentRecoveryParams, compatibleTemplateDrafts, matchesAssignmentCohort, readAssignmentRecovery, templatePublicationIssues } from "@/features/student-group-assignment/templateRecovery.js";
import "./schedule-template-recovery.css";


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


function showTemplateSuccess(message) {
  toast.success(message, {
    position: "top-right",
    duration: 5000,
    closeButton: true,
    className: "acl-template-success-toast",
  });
}

function templateForm(template) {
  return {
    major: template.major ?? "",
    semester: String(template.semester ?? ""),
    studyGroupNumber: String(template.studyGroupNumber ?? ""),
    courseAssignments: template.courseAssignments?.map(assignment => ({
      courseOfferingId: assignment.courseOfferingId?._id ?? assignment.courseOfferingId,
      assignedSlotIds: assignment.assignedSlotIds?.map(slot => slot?._id ?? slot) ?? [],
    })) ?? [],
  };
}

async function loadOfferings(termId, signal, allPages) {
  const first = await getCourseOfferings(termId, 1, 100, { signal });
  const offerings = [...first.data];
  if (allPages) {
    for (let page = 2; page <= (first.meta?.totalPages ?? 1); page++) {
      const result = await getCourseOfferings(termId, page, 100, { signal });
      offerings.push(...result.data);
    }
  }
  return offerings;
}

export default function CoordinatorStandardScheduleTemplatesPage() {
  const { state } = useLocation();
  const recovery = readAssignmentRecovery(state?.assignmentRecovery);
  const draftId = recovery && typeof state?.draftId === "string" ? state.draftId : null;
  return <ScheduleTemplates key={recovery ? `${assignmentRecoveryParams(recovery)}:${draftId ?? ""}` : "directory"} recovery={recovery} draftId={draftId} />;
}

function ScheduleTemplates({ recovery, draftId }) {
  const navigate = useNavigate();
  const recoveryInitialized = useRef(false);
  const writeInFlight = useRef(false);
  const [savedRecovery, setSavedRecovery] = useState(null);
  const [recoveryUnavailable, setRecoveryUnavailable] = useState("");
  const [confirmedPublicationId, setConfirmedPublicationId] = useState(null);
  const [initialForm, setInitialForm] = useState(emptyForm);
  const { user } = useAuth();
  const recoveryTermId = recovery?.termId;
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [loadError, setLoadError] = useState("");
  const [publicationDenied, setPublicationDenied] = useState(false);

  const {
    status: termsStatus,
    terms,
    error: termsError,
    retry: retryTerms,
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

  const selectedTermId =
    recoveryTermId || termId || String(terms[0]?._id ?? "");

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

        setLoadError("");
        const [templateData, offeringData] = await Promise.all([
          recoveryTermId
            ? loadAssignmentTemplates(selectedTermId, controller.signal)
            : getStandardScheduleTemplates(selectedTermId, 1, 20, { signal: controller.signal })
              .then(result => result.data ?? []),
          loadOfferings(selectedTermId, controller.signal, Boolean(recoveryTermId)),
        ]);

        if (!controller.signal.aborted) {
          setTemplates(templateData);
          setOfferings(offeringData);
          if (recovery && !recoveryInitialized.current) {
            const drafts = compatibleTemplateDrafts(templateData, recovery);
            const existingDraft = draftId ? drafts.find(item => String(item._id) === draftId) : drafts[0];
            const published = templateData.some(item => item.publicationStatus === "PUBLISHED" && matchesAssignmentCohort(item, recovery));
            if (draftId && !existingDraft) {
              setRecoveryUnavailable("This draft is no longer available. Return to assignment to check the latest groups.");
            } else if (!existingDraft && published) {
              setRecoveryUnavailable("A published group is already available for the selected term, major, and semester. Return to assignment to select it.");
            } else {
              const prefilled = existingDraft ? templateForm(existingDraft) : { ...emptyForm, major: recovery.major, semester: recovery.semester };
              setEditingTemplate(existingDraft ?? null);
              setInitialForm(prefilled);
              setForm(prefilled);
              setEditorOpen(true);
            }
            recoveryInitialized.current = true;
          }
        }
      } catch (requestError) {
        if (
          controller.signal.aborted ||
          requestError?.name === "CanceledError"
        ) {
          return;
        }

        setTemplates([]);
        setOfferings([]);

        setLoadError(getErrorMessage(requestError, "Failed to load standard schedule template data."));
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadData();

    return () => controller.abort();
  }, [selectedTermId, recoveryTermId, recovery, draftId, loadAttempt]);


  useEffect(() => {
    if (editorOpen) {
      editorTitle.current?.focus();
    } else if (returnFocus.current) {
      createButton.current?.focus();
      returnFocus.current = false;
    }
  }, [editorOpen]);

  function handleTermChange(value) {
    if (recovery || value === selectedTermId) return;

    setLoading(true);
    setSelectedTemplateId(null);
    setTermId(value);

    setEditingTemplate(null);
    setForm(emptyForm);

    setTemplates([]);
    setOfferings([]);

    setError("");
    setLoadError("");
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
    returnFocus.current = true;
    setEditorOpen(true);
  }

  function handleEdit(template) {
    openEditor();
    setEditingTemplate(template);
    const prefilled = templateForm(template);
    setInitialForm(prefilled);
    setForm(prefilled);
  }

  const unsavedChanges = Boolean(recovery && editorOpen && JSON.stringify(form) !== JSON.stringify(initialForm));
  useEffect(() => {
    if (!unsavedChanges) return;
    const warn = event => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsavedChanges]);

  function confirmDiscard() {
    return !unsavedChanges || window.confirm("Leave this form and discard your unsaved template changes?");
  }

  function returnToAssignment() {
    if (!recovery || writeInFlight.current || !confirmDiscard()) return;
    navigate(`/coordinator/student-group-assignment?${assignmentRecoveryParams(recovery)}`, {
      state: { assignmentReturn: recovery, publishedTemplateId: confirmedPublicationId },
    });
  }

  function closeEditor() {
    if (recovery && !savedRecovery) {
      returnToAssignment();
      return;
    }
    if (writeInFlight.current || !confirmDiscard()) return;
    setEditorOpen(false);
    setEditingTemplate(null);
    setForm(emptyForm);
    setError("");
  }


  async function handleTogglePublication(
    template,
  ) {
    if (writeInFlight.current || (recovery && (
      user?.role !== "COORDINATOR" || publicationDenied || template.publicationStatus !== "DRAFT"
      || !matchesAssignmentCohort(template, recovery) || templatePublicationIssues(template, offerings).length
    ))) return;
    const nextStatus =
      template.publicationStatus ===
      "PUBLISHED"
        ? "DRAFT"
        : "PUBLISHED";

    writeInFlight.current = true;
    try {
      setUpdatingPublicationId(
        template._id,
      );

      setError("");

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

      if (recovery) {
        if (result.data?.publicationStatus === "PUBLISHED" && String(result.data._id) === String(template._id)
          && matchesAssignmentCohort(result.data, recovery)) {
          setConfirmedPublicationId(String(template._id));
        } else {
          setError("The server did not confirm publication for the selected academic details. Return to assignment to check the latest groups.");
        }
      } else showTemplateSuccess(
        nextStatus === "PUBLISHED"
          ? "Standard schedule template published successfully."
          : "Standard schedule template returned to draft successfully.",
      );
    } catch (requestError) {
      if (recovery && [401, 403].includes(requestError?.response?.status)) setPublicationDenied(true);
      setError(
        getErrorMessage(
          requestError,
          "Failed to update template publication status.",
        ),
      );
    } finally {
      writeInFlight.current = false;
      setUpdatingPublicationId(null);
    }
  }


  async function handleSubmit(event) {
    event.preventDefault();

    if (writeInFlight.current || (recovery && (loadingList || loadError || termsError || !selectedTerm))) return;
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

    if (recovery && templates.some(template => matchesAssignmentCohort(template, recovery)
      && Number(template.studyGroupNumber) === payload.studyGroupNumber
      && String(template._id) !== String(editingTemplate?._id))) {
      setError("This group already has a template for the selected term, major, and semester. Return to assignment to open that draft or choose another group number.");
      return;
    }

    writeInFlight.current = true;
    try {
      setSaving(true);
      setError("");

      const result = editingTemplate
        ? await updateStandardScheduleTemplate(editingTemplate._id, payload)
        : await createStandardScheduleTemplate({ academicTermId: selectedTermId, ...payload });

      setTemplates(current => editingTemplate
        ? current.map(item => item._id === editingTemplate._id ? result.data : item)
        : [...current, result.data]);

      if (recovery) {
        setSavedRecovery({ id: String(result.data._id), created: savedRecovery?.created ?? !editingTemplate });
        setSelectedTemplateId(String(result.data._id));
      } else {
        showTemplateSuccess(editingTemplate
          ? "Standard schedule template updated successfully."
          : "Standard schedule template created successfully.");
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
      writeInFlight.current = false;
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

  const savedTemplate = savedRecovery && templates.find(item => String(item._id) === savedRecovery.id);
  const published = savedTemplate?.publicationStatus === "PUBLISHED" && confirmedPublicationId === savedRecovery.id;
  const canPublish = user?.role === "COORDINATOR" && !publicationDenied;
  const issues = savedTemplate && !published ? templatePublicationIssues(savedTemplate, offerings) : [];
  const availableSlots = new Map(offerings.map(offering => [String(offering._id), new Set(offering.slots?.map(slot => String(slot._id)))]));
  const hasUnavailableSelections = recovery && form.courseAssignments.some(assignment => {
    const slots = availableSlots.get(String(assignment.courseOfferingId));
    return !slots || assignment.assignedSlotIds.some(slot => !slots.has(String(slot)));
  });
  const returnButton = () => (
    <Button type="button" variant="outline"
      disabled={saving || changingPublication} onClick={returnToAssignment}>
      <ArrowLeft size={16} aria-hidden="true" /> Return to Student Group Assignment
    </Button>
  );

  if (recovery && (loadingList || loadError || termsError || !selectedTerm || recoveryUnavailable)) {
    return (
      <div className="schedule-templates-page" data-assignment-cat-rail={recovery ? "" : undefined}>
        {returnButton()}
        {loadError || termsError ? (
          <div className="schedule-template-handoff">
            <p role="alert">{termsError || loadError}</p>
            <Button variant="outline" onClick={() => {
              if (termsError) retryTerms();
              setLoadAttempt(attempt => attempt + 1);
            }}>Try again</Button>
          </div>
        ) : <p role="status" className="schedule-template-handoff">{recoveryUnavailable || (loadingList
          ? "Loading the template editor…"
          : "This academic term is no longer available.")}</p>}
      </div>
    );
  }

  if (recovery && savedTemplate && !editorOpen) {
    return (
      <div className={`schedule-templates-page${published ? ' schedule-template-publication-workspace' : ''}`} data-assignment-cat-rail="">
        <section className="schedule-template-handoff schedule-template-confirmation" aria-labelledby="schedule-template-confirmation-title">
          <header aria-live="polite">
            <CheckCircle2 size={published ? 34 : 22} aria-hidden="true" />
            <div>
              <h2 id="schedule-template-confirmation-title">{published ? "Your study group is ready!" : savedRecovery.created
                ? "Schedule template created successfully!" : "Schedule template updated successfully!"}</h2>
              <p>{published ? "The schedule template has been successfully created and published."
                : "Publish this draft to make it available for student assignment."}</p>
            </div>
          </header>
          <dl className="schedule-template-handoff-context">
            <div><dt>Academic term</dt><dd>{termLabel}</dd></div>
            <div><dt>Major</dt><dd>{savedTemplate.major}</dd></div>
            <div><dt>Semester</dt><dd>{savedTemplate.semester}</dd></div>
            <div><dt>Study group</dt><dd>Group {savedTemplate.studyGroupNumber}</dd></div>
          </dl>
          {published ? (
            <>
              <span className="schedule-template-published-badge">Published</span>
              <div className="schedule-template-publication-action">
                <Button type="button" className="schedule-template-publication-continue" onClick={returnToAssignment}>
                  Continue to Student Group Assignment <ArrowRight aria-hidden="true" />
                </Button>
                <p>Your new study group will be automatically selected in Step 2.</p>
              </div>
            </>
          ) : (
            <>
              <ol className="schedule-template-handoff-progress" aria-label="Template progress" role="list">
                <li><Check size={15} aria-hidden="true" /><span className="sr-only">Completed: </span>{savedRecovery.created ? "Create schedule template" : "Update schedule template"}</li>
                <li aria-current="step">Publish schedule template</li>
                <li>Return to Student Group Assignment</li>
              </ol>
              {issues.length > 0 && <ul className="schedule-template-handoff-issues">{issues.map((issue, index) => <li key={index}>{issue}</li>)}</ul>}
              {!canPublish && <p>Publishing is unavailable with your current access. Ask an authorized Coordinator to publish this template.</p>}
              {error && <p role="alert" className="text-destructive">{error}</p>}
              <div className="schedule-template-handoff-actions">
                {canPublish && issues.length === 0 && <Button className="schedule-templates-primary" disabled={changingPublication}
                  onClick={() => handleTogglePublication(savedTemplate)}>{changingPublication ? "Publishing…" : "Publish template"}</Button>}
                {(issues.length > 0 || error) && (
                  <Button variant={issues.length > 0 ? "default" : "outline"}
                    className={issues.length > 0 ? "schedule-templates-primary" : undefined}
                    disabled={changingPublication} onClick={() => handleEdit(savedTemplate)}>Edit template</Button>
                )}
                {returnButton()}
              </div>
            </>
          )}
        </section>
      </div>
    );
  }

  return (
    <div className="schedule-templates-page" data-assignment-cat-rail={recovery ? "" : undefined}>
      {editorOpen ? (
        <div className="schedule-templates-editor-header">
          {recovery ? <div className="schedule-template-handoff-actions">{returnButton()}</div> : (
          <nav className="schedule-templates-breadcrumb" aria-label="Breadcrumb">
            <button type="button" onClick={closeEditor} disabled={saving}>Standard Schedule Templates</button>
            <span aria-hidden="true">/</span>
            <span aria-current="page">{editorLabel}</span>
          </nav>
          )}
          <AdvisorPageHeader
            eyebrow=""
            title={editorLabel}
            description={termLabel ?? ""}
            headingRef={editorTitle}
          />
          {recovery && <p className="schedule-template-handoff-note">Your academic details have been prefilled. Complete and publish this template to make it available for student assignment.</p>}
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
              <AcademicTermSelect
                id="template-term"
                ref={termTrigger}
                terms={terms}
                value={selectedTermId}
                onChange={handleTermChange}
                disabled={changingPublication}
              />
            </div>
          )}
        </>
      )}

      {!editorOpen && (error || (!recovery && (termsError || loadError))) && (
        <p role="alert" className="schedule-templates-message text-destructive">
          {termsError || loadError || error}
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
                readOnly={Boolean(recovery)}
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
                readOnly={Boolean(recovery)}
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

          {hasUnavailableSelections && (
            <div className="schedule-template-handoff">
              <p>Some saved offerings or slots are no longer available for this term.</p>
              <div><Button type="button" variant="outline" onClick={() => setForm(current => ({
                ...current,
                courseAssignments: current.courseAssignments
                  .filter(assignment => availableSlots.has(String(assignment.courseOfferingId)))
                  .map(assignment => ({
                    ...assignment,
                    assignedSlotIds: assignment.assignedSlotIds.filter(slot => availableSlots.get(String(assignment.courseOfferingId)).has(String(slot))),
                  })),
              }))}>Remove unavailable selections</Button></div>
            </div>
          )}
          <div className="schedule-templates-footer">
            {error && <p role="alert" className="schedule-templates-save-error text-sm text-destructive">{error}</p>}
            <div className="schedule-templates-footer-actions">
              {(!recovery || savedRecovery) && <Button type="button" variant="outline" onClick={closeEditor} disabled={saving}>
                Cancel
              </Button>}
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
      ) : !error && !loadError && !termsError ? (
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
