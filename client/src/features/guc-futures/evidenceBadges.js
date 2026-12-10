export function evidenceSourceBadge(kind) {
  switch (kind) {
    case 'COMPLETED_COURSE':
      return { label: 'Completed · Verified', className: 'border-emerald-700/40 bg-emerald-50 text-emerald-900' };
    default:
      return { label: 'Self-reported', className: 'border-amber-700/35 bg-amber-50 text-amber-900' };
  }
}
