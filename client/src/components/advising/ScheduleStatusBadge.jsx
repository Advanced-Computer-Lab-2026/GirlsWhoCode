

import {
  FileText,
  Clock3,
  CheckCircle2,
} from "lucide-react";

export default function ScheduleStatusBadge({ status }) {
  const value = String(status ?? "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");

  let label = "Not Started";
  let variant = "not-started";
  let Icon = Clock3;

  if (value === "ready_for_student_review") {
    label = "Ready For Student Review";
    variant = "review";
    Icon = FileText;
  } else if (value === "processed") {
    label = "Processed";
    variant = "processed";
    Icon = CheckCircle2;
  } else if (value === "draft") {
    label = "Draft";
    variant = "draft";
    Icon = FileText;
  } else if (value && value !== "not_started") {
    label = value
      .split("_")
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(" ");
    variant = "default";
    Icon = FileText;
  }

  return (
    <span
      className={`guc-workflow-badge guc-workflow-badge--${variant}`}
    >
      <Icon
        size={16}
        strokeWidth={2.2}
        aria-hidden="true"
      />
      <span>{label}</span>
    </span>
  );
}
