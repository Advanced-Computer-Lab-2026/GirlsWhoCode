import { CheckCircle2, Clock3 } from 'lucide-react';

/** Pure schedule status display; never derives permissions for user actions. */
export function ScheduleStatusIndicator({ state, waiting = false, loading = false }) {
  if (state === 'PROCESSED') return <span className="inline-flex items-center gap-2 border-l-2 border-[#218461] pl-3 text-sm font-semibold text-[#176549]"><CheckCircle2 className="size-4" aria-hidden="true"/>Processed</span>;
  if (state === 'READY_FOR_STUDENT_REVIEW') return <span className="inline-flex items-center gap-2 border-l-2 border-[#7760a8] pl-3 text-sm font-semibold text-[#5f4ba3]"><Clock3 className="size-4" aria-hidden="true"/>Ready for Student Review</span>;
  if (waiting || ['DRAFT','REOPENED'].includes(state)) return <span className="inline-flex items-center gap-2 border-l-2 border-[#b18d38] pl-3 text-sm font-semibold text-[#775e2d]"><Clock3 className="size-4" aria-hidden="true"/>Schedule in progress</span>;
  if (loading) return <span role="status" className="inline-flex items-center gap-2 text-sm text-[#536a80]"><span className="size-3.5 animate-spin rounded-full border-2 border-[#c6d4e0] border-t-[#375d7b]" aria-hidden="true"/>Loading schedule status…</span>;
  return null;
}
