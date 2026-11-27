import { useState } from 'react';
import AdvisorDirectoryPagination from '@/components/advising/AdvisorDirectoryPagination.jsx';
import MatchedTableSkeleton from "../../components/shared/MatchedTableSkeleton.jsx";
import TableWithoutCheckboxes from "@/components/advising/TableWithoutCheckboxes";
import { Badge } from "@/components/ui/badge";

const columns = [
  { key: "major", label: "Major" },
  { key: "semester", label: "Semester" },
  { key: "studyGroupNumber", label: "Study Group" },
  {
    key: "publicationStatus",
    label: "Status",
    render: (template) => (
      <Badge className="schedule-templates-status" data-status={template.publicationStatus}>
        {({ DRAFT: "Draft", PUBLISHED: "Published" })[template.publicationStatus] ?? template.publicationStatus}
      </Badge>
    ),
  },
  {
    key: "courses",
    label: "Courses",
    render: (template) => template.courseAssignments?.length ?? 0,
  },
];

export default function StandardScheduleTemplatesTable({
  templates = [],
  selectedTemplateId,
  onSelect,
  pageSize,
}) {
  const [page, setPage] = useState(1);
  const currentPage = pageSize ? Math.min(page, Math.max(1, Math.ceil(templates.length / pageSize))) : 1;
  const rows = pageSize ? templates.slice((currentPage - 1) * pageSize, currentPage * pageSize) : templates;
  return (<>
    <TableWithoutCheckboxes
      className="schedule-templates-selectable-table"
      columns={columns}
      rows={rows}
      getRowId={(template) => String(template._id)}
      onRowClick={onSelect}
      getRowLabel={(template) => `View details for ${template.major}, semester ${template.semester}, group ${template.studyGroupNumber}`}
      getRowClassName={(template) =>
        String(template._id) === selectedTemplateId ? "schedule-template-row--selected" : undefined
      }
      scrollLabel="Standard schedule templates"
      emptyMessage="No templates found for this term."
    />
    {pageSize && <AdvisorDirectoryPagination page={currentPage} pageSize={pageSize} total={templates.length} onPageChange={setPage} itemLabel="templates" ariaLabel="Schedule templates pagination" />}
  </>);
}

export function StandardScheduleTemplatesSkeleton() {
  return <MatchedTableSkeleton columns={columns.map(column => ({ ...column,
    skeletonPill: column.key === 'publicationStatus',
  }))} rows={5} showPagination={false} tableClassName="schedule-templates-selectable-table"
    resultsClassName="schedule-templates-results" loadingLabel="Loading standard schedule templates" />;
}
