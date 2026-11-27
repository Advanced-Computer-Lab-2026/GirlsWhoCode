import TableWithoutCheckboxes from '../advising/TableWithoutCheckboxes.jsx';

// Use the real table wrappers, data-column keys and pagination geometry.
export default function MatchedTableSkeleton({
  columns, rows = 6, loadingLabel = 'Loading records',
  showPagination = true, pageButtons = 7, embedded = false,
  tableClassName = '', scrollClassName = '', resultsClassName = '',
  footerClassName = '', skeletonLines = 1,
}) {
  // skeletonLines (table-wide) or column.skeletonLines stacks secondary lines so placeholder
  // rows match multi-line loaded rows. The default of 1 renders exactly as before.
  const placeholders = columns.map((column, index) => {
    const width = column.skeletonWidth ?? ['12ch', '15ch', '10ch', '8ch'][index % 4];
    const lines = Math.max(1, column.skeletonLines ?? skeletonLines);
    const first = (
      <span className={`acl-skeleton-line acl-matched-cell${column.skeletonPill ? ' acl-matched-pill' : ''}`}
        style={{ width }} />
    );
    // Each line sits in a box one line-height tall, so N lines match N lines of text.
    const lineBox = { display: 'flex', alignItems: 'center', height: '1lh' };
    return {
      ...column,
      render: () => (lines === 1 ? first : (
        <span style={{ display: 'inline-grid', verticalAlign: 'middle' }}>
          <span style={lineBox}>{first}</span>
          {Array.from({ length: lines - 1 }, (_, line) => (
            <span key={line} style={lineBox}>
              <span className="acl-skeleton-line acl-skeleton-line--secondary acl-matched-cell"
                style={{ width: `calc(${width} * 0.7)` }} />
            </span>
          ))}
        </span>
      )),
    };
  });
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
