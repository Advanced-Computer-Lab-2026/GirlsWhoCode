

export default function StudentTable({
  columns,
  rows,
  selectable = false,
  selectedIds = [],
  onSelectionChange,
  getRowId = (row) => row.id,
  renderActions,
  emptyMessage = "No records found.",
  onRowClick,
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

  function handleRowClick(event, row) {
    if (!onRowClick) return;

    // Do not open details when clicking interactive elements
    if (
      event.target.closest(
        'button, a, input, select, textarea, [role="button"]'
      )
    ) {
      return;
    }

    onRowClick(row);
  }

  function handleRowKeyDown(event, row) {
    if (!onRowClick) return;

    // Only respond when the row itself has focus
    if (event.target !== event.currentTarget) return;

    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onRowClick(row);
    }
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
                  <tr
                    key={id}
                    data-clickable={Boolean(onRowClick)}
                    tabIndex={onRowClick ? 0 : undefined}
                    aria-label={
                      onRowClick
                        ? `Open details for ${row.fullName || row.studentNumber || id}`
                        : undefined
                    }
                    onClick={(event) =>
                      handleRowClick(event, row)
                    }
                    onKeyDown={(event) =>
                      handleRowKeyDown(event, row)
                    }
                  >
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
