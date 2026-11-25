import PaginatedRows from './PaginatedRows.jsx';
import TableWithoutCheckboxes from './TableWithoutCheckboxes.jsx';

export default function PaginatedTable({ rows, itemLabel, ariaLabel, pageSize, integrated, ...table }) {
    return (
        <PaginatedRows rows={rows} itemLabel={itemLabel} ariaLabel={ariaLabel} pageSize={pageSize} integrated={integrated}>
            {(pageRows) => <TableWithoutCheckboxes {...table} rows={pageRows} />}
        </PaginatedRows>
    );
}
