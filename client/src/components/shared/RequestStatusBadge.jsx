const statusTones = {
  PENDING: "warning",
  APPROVED: "success",
  SUCCEEDED: "success",
  REJECTED: "danger",
  FAILED: "danger",
  CANCELLED: "danger",
  WITHDRAWN: "neutral",
};

const toneStyles = {
  warning: "acl-status-tone--warning",
  success: "acl-status-tone--success",
  danger: "acl-status-tone--danger",
  neutral: "acl-status-tone--neutral",
};

export default function RequestStatusBadge({ value }) {
  const tone = statusTones[value] ?? "neutral";
  return (
    <span data-request-status={String(value ?? "").toUpperCase()} className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${toneStyles[tone]}`}>
      {value ? value.charAt(0) + value.slice(1).toLowerCase() : "Unknown"}
    </span>
  );
}
