import { useEffect, useState, useMemo } from 'react';
import { GraduationCap, CheckCircle2, AlertCircle, Clock3 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger } from '@/components/ui/select';
import TableWithoutCheckboxes from '@/components/advising/TableWithoutCheckboxes.jsx';
import { SkeletonRows } from '@/components/shared/ApprovedSkeletons.jsx';
import { getGraduationPlan } from '../api/graduationPlan.js';
import { StudentExitExamRequestsSection } from '../features/graduation-plan/StudentExitExamRequestsSection.jsx';
import './student-graduation-plan.css';

function formatDate(dateVal) {
    if (!dateVal) return '—';
    return new Date(dateVal).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
    });
}

export function StudentGraduationPlanPage() {
    const [loading, setLoading] = useState(true);
    const [data, setData] = useState(null);
    const [error, setError] = useState(null);

    const fetchPlan = () => {
        setLoading(true);
        setError(null);
        getGraduationPlan('me')
            .then((res) => {
                setData(res);
                setLoading(false);
            })
            .catch((err) => {
                setError(
                    err.response?.data?.error?.message ||
                        'Failed to load your graduation plan.'
                );
                setLoading(false);
            });
    };

    useEffect(() => {
        fetchPlan();
    }, []);

    // Legacy /student/exit-exams links land on the consolidated request history.
    useEffect(() => {
        if (window.location.hash !== '#exit-exam-requests') return;
        const target = document.getElementById('exit-exam-requests');
        if (target) target.scrollIntoView({ block: 'start' });
    }, [loading]);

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
    const effectiveIndex = selectedIndex < 0 ? 0 : selectedIndex;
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

    return (
        <main className="graduation-plan student-graduation-plan" data-winter-protect-controls="">
            <header className="graduation-plan__page-header">
                <div className="graduation-plan__heading">
                    <GraduationCap aria-hidden="true" className="graduation-plan__title-icon" />
                    <div>
                        <h1>My Graduation Plan</h1>
                        <p>{student ? `${student.major || 'Your degree'} · Semester ${student.currentSemester ?? '—'}` : 'Your accepted academic plan'}</p>
                    </div>
                </div>
                {plan?.status === 'ACCEPTED' && (
                    <Badge variant="outline" className="graduation-plan__accepted"><CheckCircle2 aria-hidden="true" /> Accepted</Badge>
                )}
            </header>

            {loading ? (
                <SkeletonRows count={3} variant="card" label="Loading graduation plan" />
            ) : error ? (
                <div role="alert" className="graduation-plan__message">
                    <AlertCircle aria-hidden="true" size={27} />
                    <p>{error}</p>
                    <Button type="button" variant="outline" size="sm" onClick={fetchPlan}>Try Again</Button>
                </div>
            ) : !plan || plan.status !== 'ACCEPTED' ? (
                <section className="graduation-plan__message graduation-plan__no-plan" role="region" aria-labelledby="graduation-plan-empty-title">
                    <Clock3 aria-hidden="true" size={24} />
                    <h2 id="graduation-plan-empty-title">No accepted graduation plan available yet</h2>
                    <p>Your advisor will prepare your plan, and it will appear here once the advising coordinator accepts it.</p>
                    {student?.assignedAdvisor && <p className="graduation-plan__advisor-info">Assigned advisor: <strong>{student.assignedAdvisor.fullName}</strong></p>}
                </section>
            ) : (
                <div className="graduation-plan__body">
                    <section className="graduation-plan__workspace" role="region" aria-label="Accepted graduation plan">
                        <div className="graduation-plan__toolbar">
                            <div className="graduation-plan__term-picker">
                                <label htmlFor="graduation-plan-term">Academic term</label>
                                {selectedSection ? (
                                    <Select value={selectedId} onValueChange={setSelectedTermId}>
                                        <SelectTrigger id="graduation-plan-term" aria-label="Academic term" className="graduation-plan__select">
                                            <span className="graduation-plan__selected-term">{termLabel(selectedSection.term)}</span>
                                        </SelectTrigger>
                                        <SelectContent align="start">
                                            {plannedTerms.map(({ term }) => (
                                                <SelectItem key={String(term._id)} value={String(term._id)}>{termLabel(term)}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                ) : <p className="graduation-plan__no-terms">No scheduled terms in this plan</p>}
                            </div>
                            {selectedSection && (
                                <div className="graduation-plan__credits">
                                    <span>Planned credit hours</span>
                                    <strong>{selectedSection.credits}{selectedSection.term.allowance != null && (
                                        <small> / {selectedSection.term.allowance} allowed</small>
                                    )}</strong>
                                </div>
                            )}
                        </div>

                        <div className="graduation-plan__table-space">
                            {selectedSection ? (
                                <TableWithoutCheckboxes
                                    className="graduation-plan__table"
                                    columns={courseColumns}
                                    rows={selectedSection.assignments}
                                    getRowId={(row) => String(row._id || row.courseId?._id || row.courseId?.courseCode)}
                                    scrollLabel="Courses planned for selected academic term"
                                />
                            ) : (
                                <div className="graduation-plan__empty-courses">No scheduled courses appear in this accepted plan.</div>
                            )}
                        </div>
                    </section>

                </div>
            )}
            <StudentExitExamRequestsSection plan={plan?.status === 'ACCEPTED' ? plan : null} student={student} exitExamAssignments={plan?.status === 'ACCEPTED' ? exitExamAssignments : []} />
        </main>
    );
}

export default StudentGraduationPlanPage;
