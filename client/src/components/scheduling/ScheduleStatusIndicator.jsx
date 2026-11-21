import { SkeletonLine } from '../../features/student-scheduling/SchedulingContentSkeleton.jsx';
import { CheckCircle2, Clock3 } from 'lucide-react';

/** Pure schedule status display; never derives permissions for user actions. */
export function ScheduleStatusIndicator({ state, waiting = false, loading = false }) {
  if (loading) return <span role="status" aria-label="Loading schedule status…"><SkeletonLine width={142} height={18} /></span>;
  if (state === 'PROCESSED') return <span className="inline-flex items-center gap-2 border-l-2 border-[color:var(--guc-schedule-success)] pl-3 text-sm font-semibold text-[color:var(--guc-schedule-success-text)]"><CheckCircle2 className="size-4" aria-hidden="true"/>Processed</span>;
  if (state === 'READY_FOR_STUDENT_REVIEW') return <span className="inline-flex items-center gap-2 border-l-2 border-[color:var(--guc-schedule-review)] pl-3 text-sm font-semibold text-[color:var(--guc-schedule-review-text)]"><Clock3 className="size-4" aria-hidden="true"/>Ready for Student Review</span>;
  if (waiting || ['DRAFT','REOPENED'].includes(state)) return <span className="inline-flex items-center gap-2 border-l-2 border-[color:var(--guc-schedule-waiting)] pl-3 text-sm font-semibold text-[color:var(--guc-schedule-waiting-text)]"><Clock3 className="size-4" aria-hidden="true"/>Schedule in progress</span>;
  return null;
}
