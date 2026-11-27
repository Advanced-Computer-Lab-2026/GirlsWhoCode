import React from 'react';
import { DirectoryResultsSkeleton } from '../../features/advising-directory/DirectorySkeletons.jsx';

/**
 * Unified skeleton fallback for Coordinator table pages.
 * Displays a realistic page header, search/filter toolbar, and table card with shimmering lines,
 * eliminating generic spinners and layout shift during route lazy-loading and initial fetch.
 */
export function CoordinatorTablePageSkeleton({
  titleWidth = 260,
  eyebrowWidth = 120,
  descriptionWidth = 'min(440px, 90%)',
  showToolbar = true,
  rows = 6,
  columns,
  showPagination = true,
  requestTable = false,
  loadingLabel = 'Loading coordinator page',
}) {
  return (
    <main
      className="coordinator-group-one coordinator-directory advisor-directory-page guc-redesigned-directory acl-page-skeleton"
      aria-busy="true"
      role="status"
      aria-label={loadingLabel}
    >
      <div className="acl-skeleton-heading" aria-hidden="true">
        {eyebrowWidth > 0 && (
          <span
            className="acl-skeleton-line"
            style={{ width: `${eyebrowWidth}px`, height: '12px' }}
          />
        )}
        <span
          className="acl-skeleton-line acl-skeleton-heading-title"
          style={{ width: `${titleWidth}px`, height: '32px' }}
        />
        <span
          className="acl-skeleton-line"
          style={{ width: descriptionWidth, height: '14px' }}
        />
      </div>

      {showToolbar && (
        <div
          className="acl-skeleton-toolbar"
          aria-hidden="true"
          style={{ marginBottom: '1.25rem' }}
        >
          <span
            className="acl-skeleton-line acl-skeleton-search"
            style={{ flex: '1 1 auto', height: '40px', borderRadius: '11px' }}
          />
          <span
            className="acl-skeleton-line acl-skeleton-button"
            style={{ width: '110px', height: '36px', borderRadius: '10px' }}
          />
          <span
            className="acl-skeleton-line acl-skeleton-button"
            style={{ width: '90px', height: '36px', borderRadius: '10px' }}
          />
        </div>
      )}

      <DirectoryResultsSkeleton
        rows={rows}
        columns={columns}
        loadingLabel={loadingLabel}
        showPagination={showPagination}
        requestTable={requestTable}
      />
    </main>
  );
}

export default CoordinatorTablePageSkeleton;
