import TableWithoutCheckboxes from '../advising/TableWithoutCheckboxes.jsx';

// Use the real table wrappers, data-column keys and pagination geometry.
export default function MatchedTableSkeleton({
  columns, rows = 6, loadingLabel = 'Loading records',
  showPagination = true, pageButtons = 7, embedded = false,
  tableClassName = '', scrollClassName = '', resultsClassName = '',
  footerClassName = '',
}) {
  const placeholders = columns.map((column, index) => ({
    ...column,
    render: () => (
      <span className={`acl-skeleton-line acl-matched-cell${column.skeletonPill ? ' acl-matched-pill' : ''}`}
        style={{ width: column.skeletonWidth ?? ['12ch', '15ch', '10ch', '8ch'][index % 4] }} />
    ),
  }));
  const table = <TableWithoutCheckboxes className={tableClassName} columns={placeholders}
    rows={Array.from({ length: Math.max(1, rows) }, (_, id) => ({ id }))} />;
  const footer = showPagination && (
    <div className={footerClassName || undefined}>
      <div className="guc-advisor-pagination">
        <span className="guc-advisor-pagination-summary"><span className="acl-skeleton-line acl-matched-cell" style={{ width: '18ch' }} /></span>
        <div className="guc-advisor-pagination-controls">
          {Array.from({ length: pageButtons }, (_, index) => (
            <span key={index} className="guc-advisor-pagination-button acl-matched-page-button"><span className="acl-skeleton-line acl-matched-cell" style={{ width: '1ch' }} /></span>
          ))}
        </div>
      </div>
    </div>
  );
  const Container = embedded ? "div" : "section";
  return (
    <Container className={`${embedded ? '' : 'guc-directory-results acl-directory-sheet '}acl-matched-skeleton ${resultsClassName}`.trim()}
      role="status" aria-busy="true" aria-label={loadingLabel}>
      <span className="sr-only">{loadingLabel}</span>
      <div aria-hidden="true">
        {scrollClassName ? <div className={scrollClassName}>{table}</div> : table}
        {footer}
      </div>
    </Container>
  );
}
