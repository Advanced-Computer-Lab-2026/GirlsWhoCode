import { SkeletonLine } from '../student-scheduling/SchedulingContentSkeleton.jsx';

export function SlotComparisonSkeleton() {
  return (
    <div role="status" aria-label="Loading slot comparison" aria-busy="true" className="mai-slot-skeleton">
      <div className="mai-slot-grid">
        {[0, 1].map(i => (
          <div key={i} className="mai-slot-column">
            <SkeletonLine width="55%" height={11} />
            <div className="mai-slot-current">
              <div className="mai-slot-card-heading"><SkeletonLine width="42%" height={19} /><SkeletonLine width="25%" height={12} /></div>
              <div className="mai-slot-meetings">
                <div className="mai-slot-meeting-details">
                  {[65, 50, 45].map(w => <div key={w}><SkeletonLine width={15} height={15} /><SkeletonLine width={`${w}%`} height={13} /></div>)}
                </div>
              </div>
              <div className="mai-slot-footer"><SkeletonLine width="70%" /><SkeletonLine width="55%" height={11} /></div>
            </div>
          </div>
        ))}
      </div>
      <div className="mai-slot-navigation" aria-hidden="true">{Array.from({length: 6}, (_, i) => <SkeletonLine key={i} width={8} height={8} />)}</div>
    </div>
  );
}

export function SlotRequestSkeleton() {
  return (
    <div role="status" aria-label="Loading request details" aria-busy="true" className="mai-slot-comparison mai-slot-skeleton">
      <div className="mai-slot-metadata">
        {[0, 1, 2, 3].map(i => <div key={i} className="mai-slot-skeleton-field"><SkeletonLine width="45%" height={10} /><SkeletonLine width={i === 0 ? '85%' : '65%'} height={16} /></div>)}
      </div>
      <div className="mai-slot-preference mai-slot-skeleton-field"><SkeletonLine width="40%" height={11} /><SkeletonLine width="72%" height={13} /></div>
      <SkeletonLine width="35%" height={15} />
      <SlotComparisonSkeleton />
      <div className="mai-slot-decision">
        <div className="mai-slot-skeleton-actions"><SkeletonLine width={130} height={32} /><SkeletonLine width={130} height={32} /></div>
        <SkeletonLine width="30%" height={12} />
        <SkeletonLine width="100%" height={52} />
      </div>
    </div>
  );
}
