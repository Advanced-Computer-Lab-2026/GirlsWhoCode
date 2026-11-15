import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../ui/table.jsx';

/**
 * Presentational, controlled table for selectable catalogue rows.
 * The parent owns data fetching, selection, and pagination.
 * A primary-cell button gives keyboard users a clear way to select rows.
 */
export default function SelectableDataTable({
  columns,
  rows,
  getRowId,
  selectedId,
  onSelectRow,
  getRowLabel,
  tableClassName = '',
  rowClassName = '',
  primaryCellClassName = '',
  primaryButtonClassName = '',
  caption,
}) {
  return (
    <Table className={tableClassName}>
      {caption && <caption className="sr-only">{caption}</caption>}
      <TableHeader>
        <TableRow>
          {columns.map((column, columnIndex) => (
            <TableHead
              key={column.key}
              scope="col"
              className={[
                columnIndex === 0 ? 'rounded-tl-xl' : '',
                columnIndex === columns.length - 1 ? 'rounded-tr-xl' : '',
              ].filter(Boolean).join(' ')}
            >
              {column.label}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row, rowIndex) => {
          const id = getRowId(row);
          const selected = id === selectedId;
          return (
            <TableRow
              key={id}
              aria-selected={selected}
              data-state={selected ? 'selected' : undefined}
              onClick={() => onSelectRow(row)}
              className={rowClassName}
            >
              {columns.map((column, columnIndex) => (
                <TableCell
                  key={column.key}
                  className={[
                    column.cellClassName || (columnIndex === 0 ? primaryCellClassName : ''),
                    rowIndex === rows.length - 1 && columnIndex === 0 ? 'rounded-bl-xl' : '',
                    rowIndex === rows.length - 1 && columnIndex === columns.length - 1 ? 'rounded-br-xl' : '',
                  ].filter(Boolean).join(' ')}
                >
                  {columnIndex === 0 ? (
                    <button
                      type="button"
                      className={primaryButtonClassName}
                      onClick={(event) => {
                        event.stopPropagation();
                        onSelectRow(row);
                      }}
                      aria-label={getRowLabel(row)}
                      aria-pressed={selected}
                    >
                      {column.render(row)}
                    </button>
                  ) : column.render(row)}
                </TableCell>
              ))}
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
