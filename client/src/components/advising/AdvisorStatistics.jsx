
import {
  Users,
  CheckCircle2,
  Clock3,
  Circle,
  Flag,
} from "lucide-react";

const ITEMS = [
  {
    key: "total",
    label: "Total Students",
    Icon: Users,
    iconClass: "bg-guc-error-soft text-guc-crimson",
  },
  {
    key: "processed",
    label: "Processed",
    Icon: CheckCircle2,
    iconClass: "bg-guc-success-soft text-guc-success",
  },
  {
    key: "ready",
    label: "Ready for Review",
    Icon: Clock3,
    iconClass: "bg-guc-warning-soft text-guc-warning",
  },
  {
    key: "notStarted",
    label: "Not Started",
    Icon: Circle,
    iconClass: "bg-muted text-muted-foreground",
  },
  {
    key: "pending",
    label: "Pending Request",
    Icon: Flag,
    iconClass: "bg-guc-error-soft text-guc-error",
  },
];

export default function AdvisorStatistics({
  counts,
  description,
}) {
  return (
    <section aria-label="Directory statistics">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {ITEMS.map(({ key, label, Icon, iconClass }) => (
          <div
            key={key}
            className="flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-4 shadow-[0_4px_14px_rgba(45,30,32,0.05)]"
          >
            <span
              className={`flex size-10 shrink-0 items-center justify-center rounded-full ${iconClass}`}
            >
              <Icon size={19} aria-hidden="true" />
            </span>

            <div>
              <p className="text-2xl font-bold leading-tight text-card-foreground">
                {counts?.[key] ?? "—"}
              </p>
              <p className="text-xs text-muted-foreground">
                {label}
              </p>
            </div>
          </div>
        ))}
      </div>

      {description && (
        <p className="mt-2 text-xs text-muted-foreground">
          {description}
        </p>
      )}
    </section>
  );
}
