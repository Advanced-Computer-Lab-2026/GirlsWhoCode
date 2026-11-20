
import StudentTable from "./StudentTable.jsx";

export default function TableWithoutCheckboxes({
  className = "",
  columns = [],
  rows = [],
  getRowId = (row) => row.id,
  renderActions,
  emptyMessage = "No records found.",
  onRowClick,
  getRowLabel,
  getRowClassName,
  scrollLabel,
}) {
  return (
    <div className={`guc-shared-table ${className}`.trim()}>
      <StudentTable
        columns={columns}
        rows={rows}
        selectable={false}
        getRowId={getRowId}
        renderActions={renderActions}
        emptyMessage={emptyMessage}
        onRowClick={onRowClick}
        getRowLabel={getRowLabel}
        getRowClassName={getRowClassName}
        scrollLabel={scrollLabel}
      />
    </div>
  );
}
