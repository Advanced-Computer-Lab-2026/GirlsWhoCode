
export default function StudentTable({
  columns = [],
  rows = [],
  selectable = false,
  selectedIds = [],
  isRowSelectable,
  disableIneligibleSelection = false,
  onSelectionChange,
  selectionIndicator,
  getRowId = (row) => row.id,
  renderActions,
  emptyMessage = "No records found.",
  onRowClick,
  getRowLabel,
  getRowClassName,
  scrollLabel,
}) {
  const selectedSet = new Set(selectedIds);

  const rowIds = (isRowSelectable ? rows.filter(isRowSelectable) : rows).map(getRowId);

  const allSelected =
    rowIds.length > 0 &&
    rowIds.every((id) => selectedSet.has(id));

  const someSelected =
    rowIds.some((id) => selectedSet.has(id));

  // Toggle a single row
  function toggleRow(id) {
    const next = new Set(selectedIds);

    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }

    onSelectionChange?.([...next]);
  }

  // Toggle all rows on the current page
  function toggleAll() {
    const next = new Set(selectedIds);

    if (allSelected) {
      rowIds.forEach((id) => next.delete(id));
    } else {
      rowIds.forEach((id) => next.add(id));
    }

    onSelectionChange?.([...next]);
  }

  // Open row details unless an interactive element was clicked
  function handleRowClick(event, row) {
    if (!onRowClick) return;

    if (
      event.target.closest(
        'button, a, input, select, textarea, [role="button"]'
      )
    ) {
      return;
    }

    onRowClick(row);
  }

  // Allow keyboard navigation on clickable rows
  function handleRowKeyDown(event, row) {
    if (!onRowClick) return;

    if (event.target !== event.currentTarget) return;

    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onRowClick(row);
    }
  }

  return (
    <div className="guc-reference-students-table">
      <div className="guc-reference-table-scroll" tabIndex={scrollLabel ? 0 : undefined} role={scrollLabel ? 'region' : undefined} aria-label={scrollLabel}>
        <table className="guc-student-table">
          {/* =========================
              TABLE HEADER
              ========================= */}

          <thead>
            <tr>
              {selectable && (
                <th
                  scope="col"
                  className="guc-student-table-checkbox"
                >
                  <input
                    type="checkbox"
                    aria-label="Select all students on this page"
                    checked={allSelected}
                    disabled={isRowSelectable ? rowIds.length === 0 : undefined}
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
                <th
                  key={column.key}
                  scope="col"
                  className="guc-student-table-column"
                  data-column={column.key}
                >
                  {column.label}
                </th>
              ))}

              {renderActions && (
                <th
                  scope="col"
                  className="guc-student-table-actions"
                  data-column="actions"
                >
                  Actions
                </th>
              )}
            </tr>
          </thead>

          {/* =========================
              TABLE BODY
              ========================= */}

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
                    className={getRowClassName?.(row)}
                    data-row-id={id}
                    data-clickable={Boolean(onRowClick)}
                    tabIndex={onRowClick ? 0 : undefined}
                    aria-label={
                      onRowClick
                        ? getRowLabel?.(row) ?? `Open details for ${
                            row.fullName ||
                            row.studentNumber ||
                            id
                          }`
                        : undefined
                    }
                    onClick={(event) =>
                      handleRowClick(event, row)
                    }
                    onKeyDown={(event) =>
                      handleRowKeyDown(event, row)
                    }
                  >
                    {/* Selection checkbox */}

                    {selectable && (
                      <td className="guc-student-table-checkbox">
                        <input
                          type="checkbox"
                          aria-label={`Select student ${id}`}
                          checked={selectedSet.has(id)}
                          disabled={isRowSelectable ? !isRowSelectable(row) && (disableIneligibleSelection || !selectedSet.has(id)) : undefined}
                          onChange={() => toggleRow(id)}
                        />
                        {selectionIndicator?.(row)}
                      </td>
                    )}

                    {/* Dynamic data columns */}

                    {columns.map((column) => (
                      <td
                        key={column.key}
                        className="guc-student-table-cell"
                        data-column={column.key}
                      >
                        {column.render
                          ? column.render(row)
                          : row[column.key] ?? "—"}
                      </td>
                    ))}

                    {/* Actions column */}

                    {renderActions && (
                      <td
                        className="guc-student-table-actions"
                        data-column="actions"
                      >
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
