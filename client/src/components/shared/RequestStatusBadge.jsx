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
  warning: "bg-[#FFF3D7] text-[#B45309]",
  success: "bg-[#EAF3ED] text-[#2D5A43]",
  danger: "bg-[#FDE8E8] text-[#9B2226]",
  neutral: "bg-[#EADACD] text-[#52494B]",
};

export default function RequestStatusBadge({ value }) {
  const tone = statusTones[value] ?? "neutral";
  return (
    <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${toneStyles[tone]}`}>
      {value ? value.charAt(0) + value.slice(1).toLowerCase() : "Unknown"}
    </span>
  );
}
