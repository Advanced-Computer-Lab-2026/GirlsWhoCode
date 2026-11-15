

import { ChevronLeft, ChevronRight } from "lucide-react";

export default function AdvisorDirectoryPagination({
  page = 1,
  pageSize = 10,
  total = 0,
  onPageChange,
  itemLabel = "students",
  ariaLabel = "Student table pagination",
}) {
  const safePageSize = Math.max(1, pageSize);
  const totalPages = Math.max(
    1,
    Math.ceil(total / safePageSize)
  );

  const currentPage = Math.min(
    Math.max(1, page),
    totalPages
  );

  const start =
    total === 0 ? 0 : (currentPage - 1) * safePageSize + 1;

  const end = Math.min(currentPage * safePageSize, total);

  // Show a maximum of five page numbers at once.
  const firstPage = Math.max(
    1,
    Math.min(currentPage - 2, totalPages - 4)
  );

  const lastPage = Math.min(totalPages, firstPage + 4);

  const pageNumbers = Array.from(
    { length: lastPage - firstPage + 1 },
    (_, index) => firstPage + index
  );

  return (
    <nav
      className="guc-advisor-pagination"
      aria-label={ariaLabel}
    >
      <p className="guc-advisor-pagination-summary">
        Showing <strong>{start}–{end}</strong> of{" "}
        <strong>{total}</strong> {itemLabel}
      </p>

      <div className="guc-advisor-pagination-controls">
        <button
          type="button"
          className="guc-advisor-pagination-button"
          aria-label="Previous page"
          disabled={currentPage <= 1 || !onPageChange}
          onClick={() => onPageChange?.(currentPage - 1)}
        >
          <ChevronLeft size={18} />
        </button>

        {pageNumbers.map((pageNumber) => (
          <button
            key={pageNumber}
            type="button"
            className={`guc-advisor-pagination-button ${
              currentPage === pageNumber
                ? "guc-advisor-pagination-button--active"
                : ""
            }`}
            aria-label={`Go to page ${pageNumber}`}
            aria-current={
              currentPage === pageNumber ? "page" : undefined
            }
            disabled={!onPageChange}
            onClick={() => onPageChange?.(pageNumber)}
          >
            {pageNumber}
          </button>
        ))}

        <button
          type="button"
          className="guc-advisor-pagination-button"
          aria-label="Next page"
          disabled={
            currentPage >= totalPages || !onPageChange
          }
          onClick={() => onPageChange?.(currentPage + 1)}
        >
          <ChevronRight size={18} />
        </button>
      </div>
    </nav>
  );
}
