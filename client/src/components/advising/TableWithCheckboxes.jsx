


import { useState } from "react";
import StudentTable from "./StudentTable.jsx";

export default function TableWithCheckboxes({
  columns = [],
  rows = [],
  getRowId = (row) => row.id,
  renderActions,
  selectedIds: controlledSelectedIds,
  onSelectionChange,
  emptyMessage = "No records found.",
  onRowClick,
  getRowClassName,
}) {
  const [internalSelectedIds, setInternalSelectedIds] = useState([]);

  const isControlled = controlledSelectedIds !== undefined;

  const selectedIds = isControlled
    ? controlledSelectedIds
    : internalSelectedIds;

  function handleSelectionChange(nextSelectedIds) {
    if (!isControlled) {
      setInternalSelectedIds(nextSelectedIds);
    }

    onSelectionChange?.(nextSelectedIds);
  }

  return (
    <StudentTable
      columns={columns}
      rows={rows}
      selectable={true}
      selectedIds={selectedIds}
      onSelectionChange={handleSelectionChange}
      getRowId={getRowId}
      renderActions={renderActions}
      emptyMessage={emptyMessage}
      onRowClick={onRowClick}
      getRowClassName={getRowClassName}
    />
  );
}
