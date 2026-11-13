
import { SearchX, X } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function TableEmptyState({
  title = "No matching requests",
  description = "No requests match your current search and filters.",
  actionLabel = "Clear search and filters",
  onClear,
  showAction = true,
  className = "",
}) {
  return (
    <div
      className={`table-empty-state ${className}`}
      role="status"
    >
      <div
        className="table-empty-state__icon"
        aria-hidden="true"
      >
        <SearchX size={32} strokeWidth={1.8} />
      </div>

      <h3 className="table-empty-state__title">
        {title}
      </h3>

      <p className="table-empty-state__description">
        {description}
      </p>

      {showAction && typeof onClear === "function" && (
        <Button
          type="button"
          onClick={onClear}
          className="table-empty-state__button"
        >
          <X size={16} />
          {actionLabel}
        </Button>
      )}
    </div>
  );
}
