import { AlertCircle, CheckCircle2, Clock3, FileText } from "lucide-react";

const statusTones = new Map([
  ["not_started", "not-started"],
  ["draft", "draft"],
  ["ready_for_student_review", "review"],
  ["change_request_pending", "review"],
  ["pending_approval", "review"],
  ["ready_to_process", "review"],
  ["reopened", "review"],
  ["swap_request_open", "waiting"],
  ["awaiting_payment_choice", "waiting"],
  ["deferred_to_next_installment", "waiting"],
  ["schedule_assigned", "processed"],
  ["swap_completed", "processed"],
  ["processed", "processed"],
  ["swap_withdrawn", "default"],
  ["swap_expired", "default"],
]);

const statusIcons = {
  "not-started": Clock3,
  waiting: Clock3,
  review: AlertCircle,
  processed: CheckCircle2,
};

export default function ScheduleStatusBadge({ status }) {
  const value = String(status ?? "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_") || "not_started";

  const variant = statusTones.get(value) ?? "default";
  const Icon = statusIcons[variant] ?? FileText;
  const label = value
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");

  return (
    <span className={`guc-workflow-badge guc-workflow-badge--${variant}`}>
      <Icon size={16} strokeWidth={2.2} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
