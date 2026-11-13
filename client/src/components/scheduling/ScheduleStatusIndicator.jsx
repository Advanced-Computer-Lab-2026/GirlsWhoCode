import { CheckCircle2, Clock3 } from 'lucide-react';

/** Pure schedule status display; never derives permissions for user actions. */
export function ScheduleStatusIndicator({ state, waiting = false, loading = false }) {
  if (state === 'PROCESSED') return <span className="inline-flex items-center gap-1.5 rounded-full border border-[#bcead4] bg-[#e4f8ed] px-3 py-2 text-xs font-semibold text-[#176549]"><CheckCircle2 className="size-4"/> Processed</span>;
  if (state === 'READY_FOR_STUDENT_REVIEW') return <span className="inline-flex items-center gap-1.5 rounded-full border border-[#dfd1fb] bg-[#f1edfd] px-3 py-2 text-xs font-semibold text-[#5f4ba3]"><Clock3 className="size-4"/> Ready for Student Review</span>;
  if (waiting || ['DRAFT','REOPENED'].includes(state)) return <span className="inline-flex items-center gap-1.5 rounded-full border border-[#e1d5fa] bg-[#f3effe] px-3 py-2 text-xs font-semibold text-[#6656a7]"><Clock3 className="size-4"/> Schedule in progress</span>;
  if (loading) return <span role="status" className="text-xs text-[#536a80]">Loading status…</span>;
  return null;
}
