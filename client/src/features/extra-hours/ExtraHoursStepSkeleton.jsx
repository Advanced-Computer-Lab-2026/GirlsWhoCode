import { SkeletonLine } from '../../components/shared/ApprovedSkeletons.jsx';

export function ExtraHoursStepSkeleton({ step = 2, variant = 'content' }) {
  return (
    <div className="mai-eh-step-skeleton" role="status" aria-busy="true" aria-label={step === 1 ? 'Loading students' : step === 3 ? 'Loading request review' : 'Loading request details'}>
      {variant === 'term' ? <><SkeletonLine width={80} /><SkeletonLine height={40} /></> : step === 1 ? <>
        {Array.from({ length: 5 }, (_, i) => <div className="mai-eh-sk-student" key={i}><SkeletonLine width={18} height={18} /><div><SkeletonLine width="55%" height={16} /><SkeletonLine width="35%" height={12} /></div></div>)}
        <div className="mai-eh-sk-summary"><SkeletonLine width={110} height={32} /><SkeletonLine width={55} /><SkeletonLine width={110} height={32} /></div>
      </> : <>
        {variant === 'full' && <div className="mai-eh-sk-summary"><SkeletonLine width="45%" height={22} /><SkeletonLine width="30%" height={40} /></div>}
        <SkeletonLine width="38%" height={20} />
        <SkeletonLine width="72%" height={13} />
        <div className="mai-eh-sk-course"><SkeletonLine width="45%" /><SkeletonLine width={70} /><SkeletonLine width={85} /></div>
        {Array.from({ length: 4 }, (_, i) => <div className="mai-eh-sk-course" key={i}><div className="mai-eh-sk-student">{step !== 3 && <SkeletonLine width={18} height={18} />}<div><SkeletonLine width="65%" height={17} /><SkeletonLine width="48%" height={12} /><SkeletonLine width="35%" height={12} /></div></div><SkeletonLine width={56} height={step === 3 ? 16 : 34} /><SkeletonLine width={85} height={16} /></div>)}
        <div className="mai-eh-sk-summary"><div><SkeletonLine width={100} /><SkeletonLine width={145} height={20} /></div><div><SkeletonLine width={90} /><SkeletonLine width={120} height={24} /></div></div>
      </>}
    </div>
  );
}
