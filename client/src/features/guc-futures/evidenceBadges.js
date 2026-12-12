export function evidenceSourceBadge(kind) {
  switch (kind) {
    case 'COMPLETED_COURSE':
      return { label: 'Completed · Verified', className: 'border-emerald-700/40 bg-emerald-50 text-emerald-900' };
    case 'CURRENT_COURSE':
      return { label: 'Current coursework', className: 'border-sky-700/40 bg-sky-50 text-sky-900' };
    case 'ASSIGNED_BACHELOR_PROJECT':
      return { label: 'Assigned project', className: 'border-sky-700/40 bg-sky-50 text-sky-900' };
    case 'ACCEPTED_ACADEMIC_PLAN':
      return { label: 'Planned coursework', className: 'border-sky-700/40 bg-sky-50 text-sky-900' };
    default:
      return { label: 'Self-reported', className: 'border-amber-700/35 bg-amber-50 text-amber-900' };
  }
}
