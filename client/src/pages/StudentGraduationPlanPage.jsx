import { useEffect, useState, useMemo } from 'react';
import {
    GraduationCap,
    CheckCircle2,
    RefreshCw,
    AlertCircle,
    BookOpen,
    Calendar,
    MessageSquare,
    FileCheck2,
    UserCheck,
    Clock,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import PageLoadingFallback from '@/components/shared/PageLoadingFallback.jsx';
import { getGraduationPlan } from '../api/graduationPlan.js';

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
                    academicYear: termRef?.academicYear || 'Scheduled Term',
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

    return (
        <div className="space-y-6 max-w-6xl mx-auto">
            {/* Page Header */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b pb-5">
                <div className="space-y-1">
                    <div className="flex items-center gap-2.5 flex-wrap">
                        <GraduationCap className="size-6 text-primary" />
                        <h1 className="text-2xl font-bold tracking-tight text-foreground">
                            My Graduation Plan
                        </h1>
                        {plan?.status === 'ACCEPTED' && (
                            <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 hover:bg-emerald-100">
                                <CheckCircle2 className="size-3.5 mr-1" />
                                Accepted
                            </Badge>
                        )}
                    </div>
                    <p className="text-sm text-muted-foreground">
                        {student ? (
                            <>
                                {student.fullName} ·{' '}
                                <span className="font-mono">{student.studentNumber}</span> ·{' '}
                                {student.major} · Semester {student.currentSemester}
                            </>
                        ) : (
                            'View your coordinator-approved graduation schedule and remaining degree courses.'
                        )}
                    </p>
                </div>

                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={fetchPlan}
                    disabled={loading}
                >
                    <RefreshCw className={`size-4 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
                    Refresh
                </Button>
            </div>

            {/* Body */}
            {loading ? (
                <PageLoadingFallback />
            ) : error ? (
                <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-6 text-center text-destructive">
                    <AlertCircle className="mx-auto size-8 mb-2" />
                    <p className="font-semibold">{error}</p>
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={fetchPlan}
                        className="mt-4"
                    >
                        Try Again
                    </Button>
                </div>
            ) : !plan ? (
                <Card className="p-10 text-center space-y-3">
                    <Clock className="mx-auto size-10 text-muted-foreground/60" />
                    <h2 className="text-lg font-semibold text-foreground">
                        No Accepted Graduation Plan Available Yet
                    </h2>
                    <p className="text-sm text-muted-foreground max-w-lg mx-auto">
                        Your graduation plan becomes visible here only after your academic advisor submits it and the advising coordinator reviews and accepts it.
                    </p>
                    {student?.assignedAdvisor && (
                        <p className="text-xs text-muted-foreground pt-2">
                            Assigned Advisor:{' '}
                            <span className="font-medium text-foreground">
                                {student.assignedAdvisor.fullName}
                            </span>{' '}
                            ({student.assignedAdvisor.gucEmail})
                        </p>
                    )}
                </Card>
            ) : (
                <div className="space-y-6">
                    {/* Approval & Metadata Summary Card */}
                    <Card className="p-5 space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                            <div className="space-y-1">
                                <div className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                                    <UserCheck className="size-3.5" />
                                    Prepared By Advisor
                                </div>
                                <p className="font-semibold text-foreground">
                                    {plan.createdByAdvisorId?.fullName ||
                                        student?.assignedAdvisor?.fullName ||
                                        'Academic Advisor'}
                                </p>
                                {plan.submittedAt && (
                                    <p className="text-xs text-muted-foreground">
                                        Submitted on {formatDate(plan.submittedAt)}
                                    </p>
                                )}
                            </div>

                            <div className="space-y-1">
                                <div className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                                    <CheckCircle2 className="size-3.5 text-emerald-600" />
                                    Accepted By Coordinator
                                </div>
                                <p className="font-semibold text-foreground">
                                    {plan.respondedByUserId?.fullName || 'Advising Coordinator'}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                    Accepted on {formatDate(plan.respondedAt)}
                                </p>
                            </div>

                            <div className="space-y-1">
                                <div className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                                    <BookOpen className="size-3.5" />
                                    Plan Summary
                                </div>
                                <p className="font-semibold text-foreground">
                                    {(plan.courseAssignments || []).length} Course(s) ·{' '}
                                    {totalPlacedCredits} Credit Hours
                                </p>
                                <p className="text-xs text-muted-foreground">
                                    {exitExamAssignments.length > 0
                                        ? `${exitExamAssignments.length} course(s) fulfilled via approved exit exam`
                                        : 'All courses scheduled across upcoming terms'}
                                </p>
                            </div>
                        </div>

                        {plan.responseNote && (
                            <div className="rounded-md bg-emerald-50/70 border border-emerald-200 p-3 text-sm space-y-1">
                                <div className="text-xs font-semibold text-emerald-900 flex items-center gap-1.5">
                                    <MessageSquare className="size-3.5" />
                                    Coordinator Note
                                </div>
                                <p className="text-emerald-950 whitespace-pre-wrap">
                                    {plan.responseNote}
                                </p>
                            </div>
                        )}
                    </Card>

                    {/* Term-by-Term Schedule */}
                    <div className="space-y-3">
                        <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                            <Calendar className="size-4 text-primary" />
                            Scheduled Academic Terms
                        </h2>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {termSections.map(({ term, assignments, credits }) => (
                                <Card key={term._id} className="p-4 space-y-3">
                                    <div className="flex items-start justify-between gap-2 border-b pb-2.5">
                                        <div>
                                            <h3 className="font-semibold text-foreground text-sm">
                                                {term.academicYear}
                                                {term.season ? ` · ${term.season}` : ''}
                                            </h3>
                                            <p className="text-xs text-muted-foreground">
                                                {term.semesterNumber
                                                    ? `Semester ${term.semesterNumber}`
                                                    : term.season === 'SUMMER'
                                                    ? 'Summer Session'
                                                    : 'Academic Term'}
                                            </p>
                                        </div>
                                        <Badge variant="outline" className="text-xs font-mono">
                                            {term.allowance != null
                                                ? `${credits} / ${term.allowance} Cr.`
                                                : `${credits} Cr.`}
                                        </Badge>
                                    </div>

                                    {assignments.length === 0 ? (
                                        <p className="text-xs text-muted-foreground py-2">
                                            No courses scheduled in this term.
                                        </p>
                                    ) : (
                                        <ul className="divide-y">
                                            {assignments.map((a, idx) => {
                                                const course = a.courseId || {};
                                                return (
                                                    <li
                                                        key={course._id || idx}
                                                        className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-sm"
                                                    >
                                                        <div className="min-w-0">
                                                            <div className="flex items-center gap-2">
                                                                <span className="font-mono text-xs font-semibold text-primary">
                                                                    {course.courseCode || 'COURSE'}
                                                                </span>
                                                                <span className="font-medium text-foreground truncate">
                                                                    {course.name || 'Untitled Course'}
                                                                </span>
                                                            </div>
                                                        </div>
                                                        <span className="text-xs font-medium text-muted-foreground shrink-0">
                                                            {course.creditHours ?? '—'} Cr.
                                                        </span>
                                                    </li>
                                                );
                                            })}
                                        </ul>
                                    )}
                                </Card>
                            ))}
                        </div>
                    </div>

                    {/* Approved Exit Exam Fulfillments */}
                    {exitExamAssignments.length > 0 && (
                        <div className="space-y-3">
                            <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                                <FileCheck2 className="size-4 text-primary" />
                                Courses Fulfilled via Approved Exit Exam
                            </h2>
                            <Card className="p-4">
                                <ul className="divide-y">
                                    {exitExamAssignments.map((a, idx) => {
                                        const course = a.courseId || {};
                                        return (
                                            <li
                                                key={course._id || idx}
                                                className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-sm"
                                            >
                                                <div className="flex items-center gap-2 min-w-0">
                                                    <span className="font-mono text-xs font-semibold text-primary">
                                                        {course.courseCode || 'COURSE'}
                                                    </span>
                                                    <span className="font-medium text-foreground truncate">
                                                        {course.name || 'Untitled Course'}
                                                    </span>
                                                </div>
                                                <div className="flex items-center gap-2 shrink-0">
                                                    <Badge className="bg-sky-100 text-sky-800 border-sky-200 hover:bg-sky-100 text-xs">
                                                        Approved Exit Exam
                                                    </Badge>
                                                    <span className="text-xs text-muted-foreground">
                                                        {course.creditHours ?? '—'} Cr.
                                                    </span>
                                                </div>
                                            </li>
                                        );
                                    })}
                                </ul>
                            </Card>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

export default StudentGraduationPlanPage;
