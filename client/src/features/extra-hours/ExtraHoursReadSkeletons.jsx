import { SkeletonLine } from '../../components/shared/ApprovedSkeletons.jsx';
import MatchedTableSkeleton from '../../components/shared/MatchedTableSkeleton.jsx';

const historyFacts = ['Request status', 'Coordinator decision', 'Settlement status'];
const drawerFacts = ['Requesting advisor', 'Request status', 'Coordinator decision', 'Settlement method', 'Settlement status'];
const chargeColumns = ['Course', 'Course credits', 'Requested hours', 'Category', 'Price / hour', 'Subtotal'].map((label, index) => ({ key: String(index), label, skeletonLines: index === 0 ? 2 : 1 }));

function Facts({ labels, className }) {
  return <dl className={className}>{labels.map(label => <div key={label}><dt>{label}</dt><dd><SkeletonLine width="min(12ch, 100%)" /></dd></div>)}</dl>;
}

export function ExtraHoursHistorySkeleton({ drawer = false, hasRequest = true }) {
  const facts = drawer ? (hasRequest ? drawerFacts : historyFacts) : historyFacts;
  return <section className={drawer ? 'eh-drawer-history-view min-w-0' : 'space-y-4'} role="status" aria-busy="true" aria-label="Loading history">
    <span className="sr-only">Loading history…</span>
    <div aria-hidden="true" className="contents">
      {drawer && <h3>Decision &amp; payment history</h3>}
      {!drawer && <h2 className="eh-section-title">Status and decision history</h2>}
      <Facts labels={facts} className={drawer ? 'eh-drawer-history-facts' : 'eh-metadata'} />
      {drawer && <h2 className="eh-section-title">Status and decision history</h2>}
      <ol className="space-y-4">{Array.from({ length: 3 }, (_, i) => <li key={i} className="rounded-lg border border-border p-4 space-y-2">
        <SkeletonLine width="65%" height={15} /><SkeletonLine width="42%" height={12} /><SkeletonLine width="86%" height={12} />
      </li>)}</ol>
    </div>
  </section>;
}

export function ExtraHoursReadSkeleton({ student = false }) {
  return <div role="status" aria-busy="true" aria-label="Loading request details" className={student ? 'space-y-4' : 'ceh-review ceh-review-organized ceh-tabbed-review'}>
    <span className="sr-only">Loading request details…</span>
    <div aria-hidden="true" className="contents">
      {student ? <>
        <section className="eh-student-overview"><div className="eh-student-overview-heading"><div className="space-y-2"><SkeletonLine width="13ch" /><SkeletonLine width="22ch" height={23} /></div><SkeletonLine width="12ch" height={24} /></div>
          <Facts className="eh-student-overview-grid" labels={['Student', 'Requesting Advisor', 'Academic term', 'Submitted · Cairo time', 'Request status', 'Coordinator decision', 'Settlement status', 'Settlement option']} />
        </section>
        <section className="eh-student-charges"><div className="eh-student-section-heading"><h2>Course charges</h2><span>All amounts in EGP</span></div><MatchedTableSkeleton embedded columns={chargeColumns} rows={2} showPagination={false} /></section>
      </> : <>
        <section className="ceh-summary"><div className="ceh-summary-main space-y-3"><SkeletonLine width="18ch" /><SkeletonLine width="65%" height={26} /><SkeletonLine width="90%" /></div><Facts labels={['Requested hours', 'Requested total']} className="ceh-summary-numbers" /></section>
        <section className="ceh-review-workflow"><div className="ceh-readonly-navigation"><div className="flex flex-wrap gap-3">{Array.from({ length: 4 }, (_, i) => <SkeletonLine key={i} width="12ch" height={32} />)}</div></div>
          <section className="ceh-card"><div className="ceh-card-heading"><h2>Courses &amp; cost breakdown</h2></div><ul className="ceh-courses ceh-itemized-courses"><li><div className="ceh-course-title space-y-2"><SkeletonLine width="9ch" /><SkeletonLine width="60%" height={18} /></div><Facts className="ceh-course-facts" labels={['Course credits', 'Category', 'Requested hours', 'Price / hour', 'Subtotal']} /></li></ul><div className="ceh-total"><span>Total requested</span><SkeletonLine width="12ch" /></div></section>
        </section>
      </>}
    </div>
  </div>;
}
