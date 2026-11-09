
import { Eye } from "lucide-react";

export default function StudentTable({
  columns,
  rows,
  selectable = false,
  selectedIds = [],
  onSelectionChange,
  getRowId = (row) => row.id,
    renderActions,
  emptyMessage = "No records found.",
}) {
  const selectedSet = new Set(selectedIds);
  const rowIds = rows.map(getRowId);

  const allSelected =
    rowIds.length > 0 &&
    rowIds.every((id) => selectedSet.has(id));

  const someSelected =
    rowIds.some((id) => selectedSet.has(id));

  function toggleRow(id) {
    const next = new Set(selectedIds);

    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }

    onSelectionChange?.([...next]);
  }

  function toggleAll() {
    const next = new Set(selectedIds);

    if (allSelected) {
      rowIds.forEach((id) => next.delete(id));
    } else {
      rowIds.forEach((id) => next.add(id));
    }

    onSelectionChange?.([...next]);
  }

  return (
    <div className="guc-reference-students-table">
      <div className="guc-reference-table-scroll">
        <table className="guc-student-table">
          <thead>
            <tr>
              {selectable && (
                <th className="guc-student-table-checkbox">
                  <input
                    type="checkbox"
                    aria-label="Select all students on this page"
                    checked={allSelected}
                    ref={(node) => {
                      if (node) {
                        node.indeterminate =
                          someSelected && !allSelected;
                      }
                    }}
                    onChange={toggleAll}
                  />
                </th>
              )}

              {columns.map((column) => (
                <th key={column.key} scope="col">
                  {column.label}
                </th>
              ))}

              {renderActions && (
                <th scope="col">Actions</th>
              )}
            </tr>
          </thead>

          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td
                  colSpan={
                    columns.length +
                    (selectable ? 1 : 0) +
                    (renderActions ? 1 : 0)
                  }
                  className="guc-student-table-empty"
                >
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              rows.map((row) => {
                const id = getRowId(row);

                return (
                  <tr key={id}>
                    {selectable && (
                      <td className="guc-student-table-checkbox">
                        <input
                          type="checkbox"
                          aria-label={`Select student ${id}`}
                          checked={selectedSet.has(id)}
                          onChange={() => toggleRow(id)}
                        />
                      </td>
                    )}

                    {columns.map((column) => (
                      <td key={column.key}>
                        {column.render
                          ? column.render(row)
                          : row[column.key] ?? "—"}
                      </td>
                    ))}

                    {renderActions && (
                      <td className="guc-student-table-actions">
                        {renderActions(row)}
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
