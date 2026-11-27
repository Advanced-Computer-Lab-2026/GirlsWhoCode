import MatchedTableSkeleton from '@/components/shared/MatchedTableSkeleton.jsx';
import { SkeletonLine } from '@/components/shared/ApprovedSkeletons.jsx';
import '../../pages/student-graduation-plan.css';

const columns = [
    { key: 'code', label: 'Course code', skeletonWidth: '8ch' },
    { key: 'title', label: 'Course title', skeletonWidth: '22ch' },
    { key: 'credits', label: 'Credits', skeletonWidth: '2ch' },
];

// Both the route fallback and the data-loading state use this exact page frame.
// No protected values or assumed approval/semester status are rendered.
export function GraduationPlanSkeleton({ section = 'courses' }) {
    const decisions = section === 'decisions';
    return (
        <main className="graduation-plan student-graduation-plan student-plan-roadmap student-plan-loading" role="status" aria-busy="true" aria-label="Loading graduation plan">
            <span className="sr-only">Loading graduation plan</span>
            <div aria-hidden="true" className="student-plan-loading-frame">
                <header className="graduation-plan__page-header">
                    <div className="graduation-plan__heading"><div>
                        <h1>My Graduation Plan</h1>
                        <p><SkeletonLine width="9rem" height={12} /></p>
                    </div></div>
                    <div className="student-plan-status"><SkeletonLine width="6rem" height={22} /></div>
                </header>
                <div className="student-plan-grid">
                    <div className="student-plan-semesters">
                        <h2>Your semesters</h2>
                        {Array.from({ length: 4 }, (_, i) => (
                            <div key={i} className="student-plan-term" data-placeholder="" data-selected={i === 0 || undefined}>
                                <span className="student-plan-term-number"><SkeletonLine width={32} height={32} style={{ borderRadius: '50%' }} /></span>
                                <span className="student-plan-loading-term-copy">
                                    <strong><SkeletonLine width="5rem" height={14} /></strong>
                                    <small><SkeletonLine width="4rem" height={10} /></small>
                                    {i === 0 && <small><SkeletonLine width="6rem" height={10} /></small>}
                                </span>
                            </div>
                        ))}
                        <p className="student-plan-semester-note">Select a semester to explore your accepted plan.</p>
                    </div>
                    <section className="graduation-plan__workspace student-plan-panel">
                        <div className="student-plan-tabs">
                            <span data-active={!decisions}>Planned courses</span>
                            <span data-active={decisions}>Plan decisions</span>
                        </div>
                        {decisions ? (
                            <div className="graduation-exam-requests student-plan-decisions">
                                <div className="student-plan-decision-row student-plan-approval-summary">
                                    <SkeletonLine width={22} height={22} style={{ borderRadius: '50%' }} />
                                    <div className="student-plan-decision-copy"><SkeletonLine width="9rem" height={18} /><SkeletonLine width="14rem" height={12} /></div>
                                    <SkeletonLine width="3rem" height={12} />
                                </div>
                                <div className="student-plan-decision-row student-plan-exam-heading"><h3>Exit exams</h3><SkeletonLine width="4rem" height={12} /></div>
                                <div className="student-plan-decision-row student-plan-exam-row"><div className="student-plan-decision-copy"><SkeletonLine width="9rem" height={14} /><SkeletonLine width="6rem" height={10} /></div><SkeletonLine width="5rem" height={12} /></div>
                            </div>
                        ) : (<>
                            <div className="student-plan-panel-heading">
                                <div><h2><SkeletonLine width="9rem" height={24} /></h2><p><SkeletonLine width="8rem" height={12} /></p></div>
                                <div className="graduation-plan__credits student-plan-credit-limit">
                                    <span>Planned credit hours</span>
                                    <strong><SkeletonLine width="5rem" height={24} style={{ marginInlineStart: 'auto' }} /></strong>
                                    <SkeletonLine height={6} />
                                    <small><SkeletonLine width="6rem" height={10} style={{ marginInlineStart: 'auto' }} /></small>
                                </div>
                            </div>
                            <div className="graduation-plan__table-space">
                                <MatchedTableSkeleton embedded showPagination={false} rows={6} columns={columns} tableClassName="graduation-plan__table" loadingLabel="Loading planned courses" />
                                <p className="student-plan-course-count"><SkeletonLine width="13rem" height={12} /></p>
                            </div>
                        </>)}
                    </section>
                </div>
            </div>
        </main>
    );
}
