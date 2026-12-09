export function evidenceSourceBadge(kind) {
  switch (kind) {
    case 'COMPLETED_COURSE':
      return { label: 'Completed · Verified', className: 'border-emerald-700/40 bg-emerald-50 text-emerald-900' };
    case 'CURRENT_COURSE':
      return { label: 'Current · Verified', className: 'border-sky-700/40 bg-sky-50 text-sky-900' };
    case 'ASSIGNED_BACHELOR_PROJECT':
      return { label: 'Bachelor project · Verified', className: 'border-teal-700/40 bg-teal-50 text-teal-900' };
    case 'ACCEPTED_ACADEMIC_PLAN':
      return { label: 'Accepted plan · Verified', className: 'border-indigo-700/40 bg-indigo-50 text-indigo-900' };
    case 'ACADEMIC_MILESTONE':
      return { label: 'Milestone · Verified', className: 'border-emerald-800/40 bg-emerald-100 text-emerald-950' };
    default:
      return { label: 'Self-reported', className: 'border-amber-700/35 bg-amber-50 text-amber-900' };
  }
}
