import { useState } from 'react';
import AdvisorDirectoryPagination from './AdvisorDirectoryPagination.jsx';

export default function PaginatedRows({ rows, children, itemLabel = 'records', ariaLabel, pageSize = 20 }) {
    const [requestedPage, setPage] = useState(1);
    const page = Math.min(requestedPage, Math.max(1, Math.ceil(rows.length / pageSize)));
    const start = (page - 1) * pageSize;

    return <>
        {children(rows.slice(start, start + pageSize))}
        {rows.length > 0 && (
            <AdvisorDirectoryPagination
                page={page}
                pageSize={pageSize}
                total={rows.length}
                onPageChange={setPage}
                itemLabel={itemLabel}
                ariaLabel={ariaLabel ?? `${itemLabel} pagination`}
            />
        )}
    </>;
}
