import { useState } from "react";
import { BookOpen, FileText, Pencil, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import DirectoryTabs from "@/components/advising/DirectoryTabs.jsx";

function field(label, value) {
  return <div className="schedule-template-details-field" key={label}><dt>{label}</dt><dd>{value ?? "—"}</dd></div>;
}

export default function StandardScheduleTemplateDetailsPanel({
  template,
  academicTerm,
  offerings = [],
  loading = false,
  updatingPublicationId = null,
  onEdit,
  onTogglePublication,
  onClose,
}) {
  // Changing the selected template defaults to Overview without a fleeting old tab.
  const [tabState, setTabState] = useState({ templateId: "", tab: "overview" });
  const selectedTemplateId = String(template?._id ?? template?.id ?? "");
  const activeTab = tabState.templateId === selectedTemplateId ? tabState.tab : "overview";

  if (loading) {
    return (
      <aside className="schedule-template-details-panel" aria-label="Loading template details" aria-busy="true">
        <div className="schedule-template-details-skeleton" aria-hidden="true">
          <div className="schedule-template-skeleton-line wide" />
          <div className="schedule-template-skeleton-line mid" />
          <div className="schedule-template-skeleton-line" />
          <div className="schedule-template-skeleton-line" />
          <div className="schedule-template-skeleton-line mid" />
        </div>
        <span className="sr-only">Loading template details</span>
      </aside>
    );
  }
  if (!template) {
    return (
      <aside className="schedule-template-details-panel schedule-template-details-panel--empty" aria-label="Template details">
        <BookOpen size={28} aria-hidden="true" />
        <h2>Template details</h2>
        <p>Select a template from the table to see its courses and management actions.</p>
      </aside>
    );
  }

  const published = String(template.publicationStatus).toUpperCase() === "PUBLISHED";
  const isUpdating = updatingPublicationId !== null && updatingPublicationId !== undefined;
  const assignments = Array.isArray(template.courseAssignments) ? template.courseAssignments : [];
  const offeringsById = new Map((offerings ?? []).map((item) => [String(item._id), item]));
  const termLabel = academicTerm
    ? [academicTerm.academicYear, academicTerm.season].filter(Boolean).join(" · ")
    : "—";

  return (
    <aside className="schedule-template-details-panel" aria-label="Selected template details">
      <div className="schedule-template-details-heading">
        <div className="schedule-template-details-heading-title">
          <FileText size={21} aria-hidden="true" />
          <div><h2>Template details</h2><p>View and manage the selected template.</p></div>
        </div>
        <button type="button" className="schedule-template-details-close" onClick={onClose} aria-label="Close template details"><X size={18} aria-hidden="true" /></button>
      </div>

      <div className="schedule-template-details-identity">
        <h3>{template.major || "—"} · Group {template.studyGroupNumber ?? "—"}</h3>
        <Badge className="schedule-templates-status" data-status={template.publicationStatus}>
          {published ? "Published" : "Draft"}
        </Badge>
      </div>
      <div className="schedule-template-details-tabs">
        <DirectoryTabs
          views={[{ id: "overview", label: "Overview" }, { id: "courses", label: "Courses" }]}
          selectedId={activeTab}
          onSelect={(tabId) => setTabState({ templateId: selectedTemplateId, tab: tabId })}
          label="Template details sections"
          variant="academic"
        />
      </div>
      <div className="schedule-template-details-tab-content">
        {activeTab === "overview" ? (
          <section className="schedule-template-details-overview" aria-label="Overview">
            <dl className="schedule-template-details-facts">
              {field("Academic Term", termLabel)}
              {field("Major", template.major)}
              {field("Semester", template.semester)}
              {field("Study Group", template.studyGroupNumber)}
              {field("Courses", assignments.length)}
            </dl>
          </section>
        ) : (
        <section className="schedule-template-details-courses" aria-label="Courses in this template">
          <h3><BookOpen size={17} aria-hidden="true" /> Courses in this Template ({assignments.length})</h3>
          {assignments.length === 0 ? (
            <p className="schedule-template-details-muted">No courses assigned yet.</p>
          ) : (
            <div className="schedule-template-course-table-region">
              <table className="schedule-template-course-table" aria-label="Courses in the selected schedule template">
                <thead>
                  <tr>
                    <th scope="col">#</th>
                    <th scope="col">Course Code</th>
                    <th scope="col">Course Name</th>
                    <th scope="col">Slots</th>
                  </tr>
                </thead>
                <tbody>
                  {assignments.map((assignment, index) => {
                    const rawOffering = assignment.courseOfferingId;
                    const offeringId = String(rawOffering?._id ?? rawOffering ?? "");
                    const offering = offeringsById.get(offeringId) ?? (rawOffering && typeof rawOffering === "object" ? rawOffering : null);
                    const course = offering?.courseId ?? assignment.courseId;
                    const courseCode = course && typeof course === "object" ? course.courseCode : undefined;
                    const courseName = course && typeof course === "object" ? course.name : undefined;
                    const slots = assignment.assignedSlotIds ?? [];
                    return (
                      <tr key={offeringId || index}>
                        <td>{index + 1}</td>
                        <td className="schedule-template-course-code-cell">{courseCode || `Course offering ${index + 1}`}</td>
                        <td className="schedule-template-course-name-cell">{courseName || "Course title unavailable"}</td>
                        <td>{slots.length}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
        )}
      </div>
      <div className="schedule-template-details-actions">
        <Button type="button" variant="default" className="schedule-template-details-edit" onClick={() => onEdit?.(template)} disabled={isUpdating}>
          <Pencil size={16} aria-hidden="true" /> Edit Template
        </Button>
        <Button type="button" className="schedule-template-details-secondary"
          variant="outline" disabled={isUpdating}
          onClick={() => onTogglePublication?.(template)}>
          {isUpdating ? "Updating…" : published ? "Return to Draft" : "Publish"}
        </Button>
      </div>
    </aside>
  );
}
