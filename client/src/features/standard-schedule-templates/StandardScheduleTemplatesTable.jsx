import TableWithoutCheckboxes from "@/components/advising/TableWithoutCheckboxes";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const columns = [
  { key: "major", label: "Major" },
  { key: "semester", label: "Semester" },
  { key: "studyGroupNumber", label: "Study Group" },
  {
    key: "publicationStatus",
    label: "Status",
    render: (template) => (
      <Badge className="schedule-templates-status" data-status={template.publicationStatus}>
        {{ DRAFT: "Draft", PUBLISHED: "Published" }[template.publicationStatus] ?? template.publicationStatus}
      </Badge>
    ),
  },
  { key: "courses", label: "Courses", render: (template) => template.courseAssignments?.length ?? 0 },
];

export default function StandardScheduleTemplatesTable({
  templates,
  onEdit,
  onTogglePublication,
  updatingPublicationId,
}) {
  return (
    <TableWithoutCheckboxes
      columns={columns}
      rows={templates}
      getRowId={(template) => template._id}
      renderActions={(template) => (
        <div className="schedule-templates-row-actions">
          <Button type="button" variant="outline" size="sm" onClick={() => onEdit(template)}
            disabled={updatingPublicationId !== null}>
            Edit
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => onTogglePublication(template)}
            disabled={updatingPublicationId !== null}>
            {updatingPublicationId === template._id
              ? "Updating…"
              : template.publicationStatus === "PUBLISHED"
                ? "Return to Draft"
                : "Publish"}
          </Button>
        </div>
      )}
    />
  );
}
