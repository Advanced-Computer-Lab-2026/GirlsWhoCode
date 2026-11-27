import MatchedTableSkeleton from '../../components/shared/MatchedTableSkeleton.jsx';
import { SkeletonLine } from '../../components/shared/ApprovedSkeletons.jsx';
const columns = (mode) => ['Course', 'Credit hours', ...(mode === 'attempts' ? ['Year / season', 'Attempt', 'Result', 'Grade'] : mode === 'remaining' ? ['Prerequisites', 'Offering season'] : [])].map((label, i) => ({ key: String(i), label }));
function CourseSection({ title, mode }) {
  return <section className="space-y-3"><h2 className="text-lg font-semibold">{title}</h2><MatchedTableSkeleton embedded columns={columns(mode)} rows={3} showPagination={false} /></section>;
}
export function AcademicReadSkeleton({ transcript = false }) {
  const label = transcript ? 'Loading transcript' : 'Loading academic history';
  return <div className="space-y-6" role="status" aria-busy="true" aria-label={label}><span className="sr-only">{label}</span><div className="contents" aria-hidden="true">
    {transcript ? <><SkeletonLine width="45%" /><section className="space-y-3"><SkeletonLine width="25%" height={20} /><MatchedTableSkeleton embedded columns={columns('attempts')} rows={4} showPagination={false} /></section></> : <>
      <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{['Student', 'Student number', 'Advisor', 'Major', 'GPA', 'Completed hours', 'Current semester'].map(label => <div key={label}><dt className="text-sm text-muted-foreground">{label}</dt><dd><SkeletonLine width="65%" /></dd></div>)}</dl>
      <CourseSection title="Completed course attempts" mode="attempts" /><CourseSection title="Current courses" mode="current" /><CourseSection title="Remaining courses" mode="remaining" />
    </>}
  </div></div>;
}
