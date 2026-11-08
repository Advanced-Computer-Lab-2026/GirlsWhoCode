
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function AdvisorDirectoryPagination({
  page,
  pageSize,
  total,
  onPageChange,
}) {
  const totalPages = Math.max(
    1,
    Math.ceil(total / pageSize)
  );

  const start =
    total === 0 ? 0 : (page - 1) * pageSize + 1;

  const end = Math.min(page * pageSize, total);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3">
      <p className="text-xs text-muted-foreground">
        Showing {start}–{end} of {total} students
      </p>

      <div className="flex items-center gap-2">
        <Button
          type="button"
          size="icon"
          variant="outline"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          aria-label="Previous page"
        >
          <ChevronLeft size={17} />
        </Button>

        <span className="min-w-16 text-center text-xs font-medium">
          {page} / {totalPages}
        </span>

        <Button
          type="button"
          size="icon"
          variant="outline"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          aria-label="Next page"
        >
          <ChevronRight size={17} />
        </Button>
      </div>
    </div>
  );
}
