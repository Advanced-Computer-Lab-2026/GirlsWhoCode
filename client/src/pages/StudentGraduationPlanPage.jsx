import { useEffect, useState, useMemo } from 'react';
import { CheckCircle2, AlertCircle, Clock3 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import TableWithoutCheckboxes from '@/components/advising/TableWithoutCheckboxes.jsx';
import { GraduationPlanSkeleton } from '../features/graduation-plan/GraduationPlanSkeleton.jsx';
import { getGraduationPlan } from '../api/graduationPlan.js';
import { useAuth } from '../context/useAuth';
import { revalidatingIdentity, useRevalidatingResource } from '../features/advising-directory/useDirectoryResource.js';
import { ResourceFreshnessNote } from '@/components/shared/ResourceFreshnessNote.jsx';
import { StudentExitExamRequestsSection } from '../features/graduation-plan/StudentExitExamRequestsSection.jsx';
import './student-graduation-plan.css';

// The student's own plan: display data only, revalidated on every visit.
const loadOwnPlan = (_key, signal) => getGraduationPlan('me', { signal });

export function StudentGraduationPlanPage() {
    const { user } = useAuth();
    const [retry, setRetry] = useState(0);
    const plan$ = useRevalidatingResource(loadOwnPlan, 'me', retry, {
        identity: revalidatingIdentity(user), resource: 'graduation-plan',
    });
    const loading = plan$.status === 'loading' || plan$.status === 'idle';
    const data = plan$.status === 'success' ? plan$.value : null;
    const error = plan$.status === 'error'
        ? plan$.error?.response?.data?.error?.message || 'Failed to load your graduation plan.'
        : null;
    const fetchPlan = () => setRetry((value) => value + 1);

    const [section, setSection] = useState(() => typeof window !== 'undefined' && window.location.hash === '#exit-exam-requests' ? 'decisions' : 'courses');
    useEffect(() => {
        const openDecisions = () => {
            if (window.location.hash === '#exit-exam-requests') setSection('decisions');
        };
        openDecisions();
        window.addEventListener('hashchange', openDecisions);
        return () => window.removeEventListener('hashchange', openDecisions);
    }, []);
    useEffect(() => {
        if (section === 'decisions' && window.location.hash === '#exit-exam-requests') {
            document.getElementById('exit-exam-requests')?.scrollIntoView({ block: 'nearest' });
        }
    }, [section, loading]);

    const student = data?.student || null;
    const plan = data?.plan || null;
    const upcomingTerms = data?.upcomingTerms || [];

    const { termSections, exitExamAssignments, totalPlacedCredits } = useMemo(() => {
        if (!plan) {
            return { termSections: [], exitExamAssignments: [], totalPlacedCredits: 0 };
        }

        const assignments = plan.courseAssignments || [];
        const byTermId = new Map();
        const exitExams = [];
        let creditSum = 0;

        assignments.forEach((assignment) => {
            const course = assignment.courseId || {};
            const credits = Number(course.creditHours) || 0;
            creditSum += credits;

            if (assignment.fulfillmentType === 'APPROVED_EXIT_EXAM') {
                exitExams.push(assignment);
                return;
            }

            const termObj = assignment.targetAcademicTermId;
            const termId = termObj?._id ? String(termObj._id) : termObj ? String(termObj) : 'unassigned';
            if (!byTermId.has(termId)) {
                byTermId.set(termId, []);
            }
            byTermId.get(termId).push(assignment);
        });

        const seenTermIds = new Set();
        const sections = upcomingTerms.map((term) => {
            const tid = String(term._id);
            seenTermIds.add(tid);
            const items = byTermId.get(tid) || [];
            const termCredits = items.reduce(
                (sum, a) => sum + (Number(a.courseId?.creditHours) || 0),
                0
            );
            return {
                term,
                assignments: items,
                credits: termCredits,
            };
        });

        // Include any assigned term not listed in upcomingTerms (e.g. historical terms)
        byTermId.forEach((items, tid) => {
            if (seenTermIds.has(tid) || items.length === 0) return;
            const termRef = items[0]?.targetAcademicTermId;
            const termCredits = items.reduce(
                (sum, a) => sum + (Number(a.courseId?.creditHours) || 0),
                0
            );
            sections.push({
                term: {
                    _id: tid,
                    academicYear: termRef?.academicYear || '',
                    season: termRef?.season || '',
                    semesterNumber: null,
                    allowance: null,
                },
                assignments: items,
                credits: termCredits,
            });
        });

        return {
            termSections: sections,
            exitExamAssignments: exitExams,
            totalPlacedCredits: creditSum,
        };
    }, [plan, upcomingTerms]);

    // Only include terms with scheduled assignments. upcomingTerms can include
    // otherwise empty catalogue terms that are not part of the accepted plan.
    const plannedTerms = useMemo(
        () => termSections.filter(({ assignments }) => assignments.length > 0),
        [termSections]
    );
    const [selectedTermId, setSelectedTermId] = useState('');
    const selectedIndex = plannedTerms.findIndex(({ term }) => String(term._id) === selectedTermId);
    const currentIndex = plannedTerms.findIndex(({ term }) => term.semesterNumber != null && student?.currentSemester != null && Number(term.semesterNumber) === Number(student.currentSemester));
    const effectiveIndex = selectedIndex >= 0 ? selectedIndex : Math.max(0, currentIndex);
    const selectedSection = plannedTerms[effectiveIndex] || null;
    const selectedId = selectedSection ? String(selectedSection.term._id) : '';

    function termLabel(term) {
        const semester = term.semesterNumber
            ? `Semester ${term.semesterNumber}`
            : term.season === 'SUMMER' ? 'Summer session' : '';
        const season = typeof term.season === 'string' ? term.season.trim() : '';
        const academicYear = typeof term.academicYear === 'string' ? term.academicYear.trim() : '';
        const description = [semester, [season, academicYear].filter(Boolean).join(' ')].filter(Boolean);
        // Database identifiers are internal keys, never user-facing term labels.
        return description.length ? description.join(' · ') : 'Academic term (details unavailable)';
    }

    const courseColumns = [
        { key: 'code', label: 'Course code', render: (row) => (
            <span className="graduation-plan__course-code">{row.courseId?.courseCode || '—'}</span>
        ) },
        { key: 'title', label: 'Course title', render: (row) => (
            <span className="graduation-plan__course-title">{row.courseId?.name || 'Untitled course'}</span>
        ) },
        { key: 'credits', label: 'Credits', render: (row) => row.courseId?.creditHours ?? '—' },
    ];

    const accepted = plan?.status === 'ACCEPTED';
    const showCourses = section === 'courses' && accepted;
    const allowance = Number(selectedSection?.term.allowance);
    const hasAllowance = selectedSection?.term.allowance != null && Number.isFinite(allowance) && allowance > 0;

    if (loading) return <GraduationPlanSkeleton section={section} />;

    return (
        <main className="graduation-plan student-graduation-plan student-plan-roadmap" data-winter-protect-controls="" aria-busy={plan$.freshness === 'refreshing' || plan$.freshness === 'stale' || undefined}>
            <header className="graduation-plan__page-header">
                <div className="graduation-plan__heading">
                    <div>
                        <h1>My Graduation Plan</h1>
                        <p>{student ? `${student.major || 'Your degree'} · Semester ${student.currentSemester ?? '—'}` : 'Your academic plan'}</p>
                    </div>
                </div>
                {accepted && <div className="student-plan-status"><Badge variant="outline" className="graduation-plan__accepted"><CheckCircle2 aria-hidden="true" /> Plan accepted</Badge></div>}
            </header>
            <ResourceFreshnessNote inline freshness={plan$.freshness === 'stale' ? 'refreshing' : plan$.freshness} savedAt={plan$.savedAt} onRetry={fetchPlan} />
            {error ? (
                <div role="alert" className="graduation-plan__message"><AlertCircle aria-hidden="true" size={27} /><p>{error}</p><Button type="button" variant="outline" size="sm" onClick={fetchPlan}>Try Again</Button></div>
            ) : !accepted ? (
                <section className="graduation-plan__message graduation-plan__no-plan" role="region" aria-labelledby="graduation-plan-empty-title">
                    <Clock3 aria-hidden="true" size={24} />
                    <h2 id="graduation-plan-empty-title">No accepted graduation plan available yet</h2>
                    <p>Your advisor will prepare your plan, and it will appear here once the advising coordinator accepts it.</p>
                    {student?.assignedAdvisor && <p className="graduation-plan__advisor-info">Assigned advisor: <strong>{student.assignedAdvisor.fullName}</strong></p>}
                </section>
            ) : null}
            <div className={accepted ? 'student-plan-grid' : 'student-plan-independent-history'}>
                {accepted && <nav className="student-plan-semesters" aria-label="Planned academic terms">
                    <h2>Your semesters</h2>
                    {plannedTerms.map(({ term }) => {
                        const id = String(term._id);
                        const current = term.semesterNumber != null && student?.currentSemester != null && Number(term.semesterNumber) === Number(student.currentSemester);
                        return <button key={id} type="button" className="student-plan-term" aria-pressed={id === selectedId} onClick={() => { setSelectedTermId(id); setSection('courses'); }}>
                            <span className="student-plan-term-number">{term.semesterNumber ?? '—'}</span>
                            <span><strong>{term.season || 'Academic term'}</strong><small>{term.academicYear || 'Details unavailable'}</small>{current && <small className="student-plan-current">Current semester</small>}</span>
                            <span className="sr-only">{termLabel(term)}</span>
                        </button>;
                    })}
                    {!plannedTerms.length && <p>No scheduled terms in this plan.</p>}
                    <p className="student-plan-semester-note">Select a semester to explore your accepted plan.</p>
                </nav>}
                <div className={accepted ? 'graduation-plan__workspace student-plan-panel' : ''}>
                    {accepted && <>
                        <div className="student-plan-tabs" role="group" aria-label="Graduation plan view">
                            <button type="button" aria-pressed={section === 'courses'} onClick={() => setSection('courses')}>Planned courses</button>
                            <button type="button" aria-pressed={section === 'decisions'} onClick={() => setSection('decisions')}>Plan decisions</button>
                        </div>
                        {showCourses && <div className="student-plan-panel-heading">
                            <div><h2>{section === 'decisions' ? 'Plan decisions' : selectedSection?.term.semesterNumber ? `Semester ${selectedSection.term.semesterNumber}` : 'Planned courses'}</h2>
                            <p>{section === 'decisions' ? 'For your entire graduation plan' : selectedSection ? [selectedSection.term.season, selectedSection.term.academicYear].filter(Boolean).join(' ') : 'No scheduled terms'}</p></div>
                            {showCourses && selectedSection && <div className="graduation-plan__credits student-plan-credit-limit"><span>Planned credit hours</span><strong>{selectedSection.credits}{hasAllowance && <small> / {allowance} allowed</small>}</strong>{hasAllowance && <><progress aria-label="Planned credits against allowed limit" max={allowance} value={Math.min(selectedSection.credits, allowance)} /><small>{selectedSection.credits > allowance ? 'Above credit limit' : selectedSection.credits === allowance ? 'At credit limit' : 'Within credit limit'}</small></>}</div>}
                        </div>}
                        {showCourses && <div className="graduation-plan__table-space">
                            {selectedSection ? <><TableWithoutCheckboxes className="graduation-plan__table" columns={courseColumns} rows={selectedSection.assignments} getRowId={(row) => String(row._id || row.courseId?._id || row.courseId?.courseCode)} scrollLabel="Courses planned for selected academic term" /><p className="student-plan-course-count">{selectedSection.assignments.length} planned courses · {selectedSection.credits} credit hours</p></> : <div className="graduation-plan__empty-courses">No scheduled courses appear in this accepted plan.</div>}
                        </div>}
                    </>}
                    {(!accepted || section === 'decisions') && <div>
                        <StudentExitExamRequestsSection plan={accepted ? plan : null} student={student} exitExamAssignments={accepted ? exitExamAssignments : []} />
                    </div>}
                </div>
            </div>
        </main>
    );
}

export default StudentGraduationPlanPage;
