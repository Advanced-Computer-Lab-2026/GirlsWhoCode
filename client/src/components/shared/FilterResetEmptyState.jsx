import { SlidersHorizontal, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * FilterResetEmptyState
 *
 * Professional empty state for tables and lists when active search or filters return 0 records.
 * Prominently surfaces a "Reset Filters" call to action so the user is never stranded at a dead end.
 */
export default function FilterResetEmptyState({
  title = "No results found",
  description = "No records matched your active filters or search criteria.",
  onReset,
  resetLabel = "Reset Filters",
  icon: Icon = SlidersHorizontal,
  className = "",
}) {
  return (
    <div
      role="status"
      className={`flex flex-col items-center justify-center py-10 px-4 text-center ${className}`}
    >
      <div className="flex size-12 items-center justify-center rounded-full bg-muted/60 text-muted-foreground mb-3 shadow-xs">
        <Icon className="size-6 text-muted-foreground/80" aria-hidden="true" />
      </div>

      <h3 className="text-base font-semibold text-foreground tracking-tight mb-1">
        {title}
      </h3>

      <p className="max-w-md text-sm text-muted-foreground mb-5 leading-relaxed">
        {description}
      </p>

      {onReset && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onReset}
          className="gap-2 font-medium border-border hover:bg-muted"
        >
          <RotateCcw className="size-3.5" aria-hidden="true" />
          <span>{resetLabel}</span>
        </Button>
      )}
    </div>
  );
}
