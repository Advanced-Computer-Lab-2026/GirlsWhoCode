import PaginatedRows from './PaginatedRows.jsx';
import TableWithoutCheckboxes from './TableWithoutCheckboxes.jsx';

export default function PaginatedTable({ rows, itemLabel, ariaLabel, pageSize, ...table }) {
    return (
        <PaginatedRows rows={rows} itemLabel={itemLabel} ariaLabel={ariaLabel} pageSize={pageSize}>
            {(pageRows) => <TableWithoutCheckboxes {...table} rows={pageRows} />}
        </PaginatedRows>
    );
}
