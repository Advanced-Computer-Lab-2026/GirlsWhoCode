


import StudentTable from "./StudentTable.jsx";

export default function TableWithoutCheckboxes({
  columns = [],
  rows = [],
  getRowId = (row) => row.id,
  renderActions,
  emptyMessage = "No records found.",
  onRowClick,
}) {
  return (
    <StudentTable
      columns={columns}
      rows={rows}
      selectable={false}
      getRowId={getRowId}
      renderActions={renderActions}
      emptyMessage={emptyMessage}
      onRowClick={onRowClick}
    />
  );
}
