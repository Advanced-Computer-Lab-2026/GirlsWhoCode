import { SkeletonLine, SkeletonRows } from './ApprovedSkeletons.jsx';

export default function PageLoadingFallback() {
    return <div className="acl-page-skeleton w-full min-h-[240px] space-y-5 p-6" role="status" aria-busy="true" aria-label="Loading page">
        <span className="sr-only">Loading page...</span>
        <div className="space-y-3" aria-hidden="true"><SkeletonLine width="min(28ch, 75%)" height={28} /><SkeletonLine width="min(46ch, 90%)" /></div>
        <div aria-hidden="true"><SkeletonRows count={4} label="Loading page content" /></div>
    </div>;
}
