
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, Clock3, Circle, AlertCircle } from "lucide-react";

const STATUS_CONFIG = {
  processed: {
    label: "Processed",
    Icon: CheckCircle2,
    className:
      "bg-guc-success-soft text-guc-success border-guc-success/20",
  },
  draft: {
    label: "Draft",
    Icon: Clock3,
    className:
      "bg-guc-warning-soft text-guc-warning border-guc-warning/20",
  },
  ready_for_student_review: {
    label: "Ready for Student Review",
    Icon: Clock3,
    className:
      "bg-guc-warning-soft text-guc-warning border-guc-warning/20",
  },
  not_started: {
    label: "Not Started",
    Icon: Circle,
    className:
      "bg-muted text-muted-foreground border-border",
  },
};

export default function ScheduleStatusBadge({ status }) {
  const normalized = String(status ?? "")
    .trim()
    .toLowerCase()
    .replaceAll(" ", "_");

  const config = STATUS_CONFIG[normalized] ?? {
    label: status
      ? String(status).replaceAll("_", " ")
      : "Unknown",
    Icon: AlertCircle,
    className:
      "bg-guc-info-soft text-guc-info border-guc-info/20",
  };

  const Icon = config.Icon;

  return (
    <Badge
      variant="outline"
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${config.className}`}
    >
      <Icon size={13} aria-hidden="true" />
      {config.label}
    </Badge>
  );
}
