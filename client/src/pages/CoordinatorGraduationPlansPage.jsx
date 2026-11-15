import { useEffect, useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    ArrowLeft,
    GraduationCap,
    CheckCircle2,
    XCircle,
    Clock,
    Search,
    RefreshCw,
    AlertCircle,
    Eye,
    BookOpen,
    Calendar,
    MessageSquare,
    AlertTriangle,
    X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import PageLoadingFallback from '@/components/shared/PageLoadingFallback.jsx';
import AdvisorPageHeader from '@/components/advising/AdvisorPageHeader.jsx';
import FilterResetEmptyState from '@/components/shared/FilterResetEmptyState.jsx';
import { useAuth } from '../context/useAuth';
import {
    getSubmittedGraduationPlans,
    decideSubmittedGraduationPlan,
} from '../api/graduationPlan.js';

export function CoordinatorGraduationPlansPage() {
    const navigate = useNavigate();
    const { user } = useAuth();
    const isCoordinator = user?.role === 'COORDINATOR';

    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [plans, setPlans] = useState([]);
    const [error, setError] = useState(null);
    const [statusFilter, setStatusFilter] = useState('ALL');
    const [advisorFilter, setAdvisorFilter] = useState('ALL');
    const [submissionDateFilter, setSubmissionDateFilter] = useState('');
    const [searchTerm, setSearchTerm] = useState('');
    const [feedback, setFeedback] = useState(null);

    // Modal state for reviewing and deciding
    const [selectedPlan, setSelectedPlan] = useState(null);
    const [decisionAction, setDecisionAction] = useState(null); // 'ACCEPTED' | 'REJECTED'
    const [responseNote, setResponseNote] = useState('');
    const [decisionError, setDecisionError] = useState(null);

    const fetchPlans = () => {
        setLoading(true);
        setError(null);
        getSubmittedGraduationPlans()
            .then((data) => {
                setPlans(Array.isArray(data) ? data : []);
                setLoading(false);
            })
            .catch((err) => {
                setError(err.response?.data?.error?.message || 'Failed to load submitted graduation plans.');
                setLoading(false);
            });
    };

    useEffect(() => {
        fetchPlans();
    }, []);

    const advisorOptions = useMemo(() => {
        if (!isCoordinator) return [];
        const map = new Map();
        plans.forEach((p) => {
            const adv = p.advisor;
            if (adv?._id && !map.has(String(adv._id))) {
                map.set(String(adv._id), {
                    _id: String(adv._id),
                    fullName: adv.fullName || adv.gucEmail || 'Advisor',
                    gucEmail: adv.gucEmail || '',
                });
            }
        });
        return Array.from(map.values()).sort((a, b) => a.fullName.localeCompare(b.fullName));
    }, [plans, isCoordinator]);

    const hasActiveFilters = Boolean(
        searchTerm.trim() ||
            statusFilter !== 'ALL' ||
            (isCoordinator && advisorFilter !== 'ALL') ||
            submissionDateFilter
    );

    const clearAllFilters = () => {
        setStatusFilter('ALL');
        setAdvisorFilter('ALL');
        setSubmissionDateFilter('');
        setSearchTerm('');
    };

    // Filtered plans
    const filteredPlans = useMemo(() => {
        const toLocalDateKey = (value) => {
            if (!value) return '';
            const d = new Date(value);
            if (Number.isNaN(d.getTime())) return '';
            const yyyy = d.getFullYear();
            const mm = String(d.getMonth() + 1).padStart(2, '0');
            const dd = String(d.getDate()).padStart(2, '0');
            return `${yyyy}-${mm}-${dd}`;
        };

        return plans.filter((p) => {
            if (statusFilter !== 'ALL' && p.status !== statusFilter) {
                return false;
            }
            if (isCoordinator && advisorFilter !== 'ALL') {
                const planAdvisorId = p.advisor?._id ? String(p.advisor._id) : '';
                if (planAdvisorId !== advisorFilter) {
                    return false;
                }
            }
            if (submissionDateFilter) {
                if (toLocalDateKey(p.submittedAt) !== submissionDateFilter) {
                    return false;
                }
            }
            if (searchTerm.trim()) {
                const q = searchTerm.toLowerCase();
                const studentName = p.student?.fullName?.toLowerCase() || '';
                const studentNumber = p.student?.studentNumber?.toLowerCase() || '';
                const advisorName = p.advisor?.fullName?.toLowerCase() || '';
                const advisorEmail = p.advisor?.gucEmail?.toLowerCase() || '';

                if (
                    !studentName.includes(q) &&
                    !studentNumber.includes(q) &&
                    !advisorName.includes(q) &&
                    !advisorEmail.includes(q)
                ) {
                    return false;
                }
            }
            return true;
        });
    }, [plans, statusFilter, advisorFilter, submissionDateFilter, searchTerm, isCoordinator]);

    const stats = useMemo(() => {
        const pending = plans.filter((p) => p.status === 'SUBMITTED').length;
        const accepted = plans.filter((p) => p.status === 'ACCEPTED').length;
        return { pending, accepted, total: plans.length };
    }, [plans]);

    const handleOpenReview = (plan) => {
        setSelectedPlan(plan);
        setDecisionAction(null);
        setResponseNote('');
        setDecisionError(null);
    };

    const handleSelectDecision = (action) => {
        setDecisionAction(action);
        setResponseNote(
            action === 'ACCEPTED'
                ? 'Approved. Student course schedule confirmed to complete all graduation requirements within one year.'
                : 'Plan returned for correction. Please adjust course placements to avoid credit overloads in the final terms.'
        );
        setDecisionError(null);
    };

    const handleConfirmDecision = async () => {
        if (!selectedPlan || !decisionAction) return;
        if (!responseNote.trim()) {
            setDecisionError('A response note is required when accepting or rejecting a graduation plan.');
            return;
        }

        try {
            setSubmitting(true);
            setDecisionError(null);
            const res = await decideSubmittedGraduationPlan(selectedPlan._id, {
                decision: decisionAction,
                responseNote: responseNote.trim(),
            });

            if (decisionAction === 'ACCEPTED') {
                // Update in list
                setPlans((prev) =>
                    prev.map((p) => (p._id === selectedPlan._id ? { ...p, status: 'ACCEPTED', coordinatorDecision: 'ACCEPTED', responseNote: responseNote.trim() } : p))
                );
                setFeedback({
                    type: 'success',
                    message: `Graduation plan for ${selectedPlan.student?.fullName || 'student'} has been accepted.`,
                });
            } else {
                // Rejection returns the plan to the advisor as a private draft, so remove from submitted list
                setPlans((prev) => prev.filter((p) => p._id !== selectedPlan._id));
                setFeedback({
                    type: 'info',
                    message: `Graduation plan for ${selectedPlan.student?.fullName || 'student'} rejected and returned to creating advisor as an editable private draft.`,
                });
            }

            setSelectedPlan(null);
        } catch (err) {
            setDecisionError(err.response?.data?.error?.message || 'Failed to submit decision.');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <main className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
            {/* Advisor Page Header */}
            <AdvisorPageHeader
                eyebrow={isCoordinator ? "COORDINATOR PORTAL" : "ADVISOR PORTAL"}
                title="Submitted Graduation Plans"
                description={
                    isCoordinator
                        ? 'Review finalized graduation plans submitted by advisors, verify degree completion within one year, and accept or return for correction.'
                        : 'Track finalized graduation plans you submitted for your advising students, monitor coordinator decisions, and review feedback.'
                }
                action={
                    <div className="flex items-center gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => navigate(isCoordinator ? '/coordinator/students' : '/advisor/students')}
                            className="gap-1.5"
                        >
                            <ArrowLeft className="size-4" />
                            Back to Students
                        </Button>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={fetchPlans}
                            disabled={loading}
                            className="gap-1.5"
                        >
                            <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} />
                            Refresh
                        </Button>
                    </div>
                }
            />

            {/* Feedback Banner */}
            {feedback && (
                <div className="flex items-center justify-between rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4 text-emerald-800 dark:text-emerald-300">
                    <div className="flex items-center gap-2 text-sm font-medium">
                        <CheckCircle2 className="size-5 shrink-0" />
                        <span>{feedback.message}</span>
                    </div>
                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setFeedback(null)}
                        className="h-7 text-xs"
                    >
                        Dismiss
                    </Button>
                </div>
            )}

            {/* Search & Filters */}
            <div className="flex flex-col lg:flex-row lg:items-end gap-3">
                <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                    <input
                        type="text"
                        placeholder={
                            isCoordinator
                                ? 'Search submitted plans by student ID (e.g. 64-10008), student name, advisor name, or advisor email...'
                                : 'Search your submitted plans by student ID (e.g. 64-10008) or student name...'
                        }
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full rounded-md border border-input bg-background pl-9 pr-4 py-2 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    />
                </div>
                <div className="flex flex-wrap items-end gap-3">
                    <div className="flex flex-col gap-1">
                        <label
                            htmlFor="plan-status-filter"
                            className="text-xs font-medium text-muted-foreground"
                        >
                            Status
                        </label>
                        <select
                            id="plan-status-filter"
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            className="h-9 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                            <option value="ALL">All Statuses</option>
                            <option value="SUBMITTED">Submitted (Pending Review)</option>
                            <option value="ACCEPTED">Accepted</option>
                        </select>
                    </div>
                    {isCoordinator && (
                        <div className="flex flex-col gap-1">
                            <label
                                htmlFor="plan-advisor-filter"
                                className="text-xs font-medium text-muted-foreground"
                            >
                                Advisor
                            </label>
                            <select
                                id="plan-advisor-filter"
                                value={advisorFilter}
                                onChange={(e) => setAdvisorFilter(e.target.value)}
                                className="h-9 min-w-[180px] rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                                <option value="ALL">All Advisors</option>
                                {advisorOptions.map((adv) => (
                                    <option key={adv._id} value={adv._id}>
                                        {adv.fullName}
                                    </option>
                                ))}
                            </select>
                        </div>
                    )}
                    <div className="flex flex-col gap-1">
                        <label
                            htmlFor="plan-submission-date-filter"
                            className="text-xs font-medium text-muted-foreground"
                        >
                            Submission Date
                        </label>
                        <input
                            id="plan-submission-date-filter"
                            type="date"
                            value={submissionDateFilter}
                            onChange={(e) => setSubmissionDateFilter(e.target.value)}
                            className="h-9 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        />
                    </div>
                    {hasActiveFilters && (
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={clearAllFilters}
                            className="h-9"
                        >
                            Clear Filters
                        </Button>
                    )}
                </div>
            </div>

            {/* Plans List */}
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
                        onClick={fetchPlans}
                        className="mt-4"
                    >
                        Try Again
                    </Button>
                </div>
            ) : filteredPlans.length === 0 ? (
                <div className="rounded-xl border border-border bg-card p-6">
                    <FilterResetEmptyState
                        title="No submitted graduation plans found"
                        description={
                            hasActiveFilters
                                ? 'No submitted plans match your current search and filter criteria.'
                                : isCoordinator
                                ? 'There are currently no graduation plans awaiting coordinator review.'
                                : 'You have not submitted any graduation plans for your advising students yet.'
                        }
                        onReset={hasActiveFilters ? clearAllFilters : undefined}
                    />
                </div>
            ) : (
                <div className="rounded-xl border border-border bg-card overflow-hidden shadow-xs">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm border-collapse">
                            <thead>
                                <tr className="bg-muted/50 border-b border-border text-muted-foreground font-semibold text-xs">
                                    <th className="py-3 px-4">Student</th>
                                    <th className="py-3 px-4">Major & GPA</th>
                                    <th className="py-3 px-4">Plan Scope</th>
                                    <th className="py-3 px-4">Submitted By</th>
                                    <th className="py-3 px-4">Status</th>
                                    <th className="py-3 px-4 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border">
                                {filteredPlans.map((plan) => (
                                    <tr key={plan._id} className="hover:bg-muted/30 transition-colors">
                                        <td className="py-3.5 px-4">
                                            <div className="font-semibold text-foreground">
                                                {plan.student?.fullName || 'Student'}
                                            </div>
                                            <div className="text-xs text-muted-foreground font-mono">
                                                {plan.student?.studentNumber || '—'}
                                            </div>
                                        </td>
                                        <td className="py-3.5 px-4">
                                            <div className="font-medium text-foreground">
                                                {plan.student?.major || '—'} · Sem {plan.student?.currentSemester || '—'}
                                            </div>
                                            <div className="text-xs text-muted-foreground">
                                                GPA: {typeof plan.student?.gpa === 'number' ? plan.student.gpa.toFixed(2) : '—'} · {plan.student?.academicStanding || 'Good'}
                                            </div>
                                        </td>
                                        <td className="py-3.5 px-4">
                                            <div className="font-semibold text-foreground">
                                                {plan.courseCount} courses
                                            </div>
                                            <div className="text-xs text-muted-foreground">
                                                {plan.totalCreditHours} Credit Hours
                                            </div>
                                        </td>
                                        <td className="py-3.5 px-4">
                                            <div className="text-foreground text-xs font-medium">
                                                {plan.advisor?.fullName || 'Advisor'}
                                            </div>
                                            <div className="text-[11px] text-muted-foreground">
                                                {plan.submittedAt ? new Date(plan.submittedAt).toLocaleDateString() : '—'}
                                            </div>
                                        </td>
                                        <td className="py-3.5 px-4 whitespace-nowrap">
                                            {plan.status === 'SUBMITTED' ? (
                                                <Badge className="bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30 gap-1 text-xs">
                                                    <Clock className="size-3" />
                                                    Pending Review
                                                </Badge>
                                            ) : (
                                                <Badge className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 gap-1 text-xs">
                                                    <CheckCircle2 className="size-3" />
                                                    Accepted
                                                </Badge>
                                            )}
                                        </td>
                                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                                            <div className="flex items-center justify-end gap-1.5">
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    size="sm"
                                                    onClick={() => navigate(isCoordinator ? `/coordinator/students/${encodeURIComponent(plan.student?._id)}/graduation-plan` : `/advisor/students/${encodeURIComponent(plan.student?._id)}/graduation-plan`, { state: { from: isCoordinator ? '/coordinator/graduation-plans' : '/advisor/graduation-plans' } })}
                                                    className="h-8 text-xs gap-1"
                                                >
                                                    Inspect Plan
                                                </Button>
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    onClick={() => handleOpenReview(plan)}
                                                    className="h-8 text-xs gap-1.5"
                                                >
                                                    <Eye className="size-3.5" />
                                                    {isCoordinator && plan.status === 'SUBMITTED' ? 'Decide' : 'View Details'}
                                                </Button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* Plan Review & Decision Modal */}
            {selectedPlan && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs overflow-y-auto animate-in fade-in duration-150"
                    onMouseDown={(e) => {
                        if (e.target === e.currentTarget && !submitting) {
                            setSelectedPlan(null);
                        }
                    }}
                >
                    <div
                        role="dialog"
                        aria-modal="true"
                        className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl border border-slate-200 dark:border-border bg-white dark:bg-card shadow-2xl overflow-hidden my-6 animate-in zoom-in-95 duration-150"
                    >
                        {/* ── TOP HEADER ── */}
                        <div className="flex items-start justify-between gap-4 p-5 border-b border-slate-100 dark:border-border bg-slate-50/70 dark:bg-muted/30">
                            <div className="flex items-center gap-3">
                                <div className="flex size-10 items-center justify-center rounded-xl bg-[#364B62]/10 text-[#364B62] dark:bg-[#364B62]/30 dark:text-blue-300 shadow-2xs">
                                    <GraduationCap className="size-5" />
                                </div>
                                <div>
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-muted-foreground block">
                                        Coordinator Graduation Plan Review
                                    </span>
                                    <h2 className="text-base font-bold text-slate-900 dark:text-foreground tracking-tight">
                                        {selectedPlan.student?.fullName || "Student"}
                                        <span className="font-mono text-xs font-normal text-slate-500 ml-2">
                                            ({selectedPlan.student?.studentNumber || "—"})
                                        </span>
                                    </h2>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setSelectedPlan(null)}
                                disabled={submitting}
                                aria-label="Close dialog"
                                className="rounded-lg p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-200/50 dark:hover:bg-muted transition-colors"
                            >
                                <X className="size-4" />
                            </button>
                        </div>

                        {/* ── SCROLLABLE BODY ── */}
                        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
                            {decisionError && (
                                <div className="rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800/40 p-3 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
                                    <AlertCircle className="size-4 shrink-0 text-red-600" />
                                    <span>{decisionError}</span>
                                </div>
                            )}

                            {/* 1. Student Identity & Scope Strip */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div className="rounded-xl border border-slate-200 dark:border-border bg-slate-50/60 dark:bg-muted/20 p-3.5 space-y-1">
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                                        Student Profile
                                    </span>
                                    <div className="font-bold text-sm text-slate-900 dark:text-foreground">
                                        {selectedPlan.student?.major || "—"} · Sem {selectedPlan.student?.currentSemester || "—"}
                                    </div>
                                    <div className="text-slate-500 text-[11px]">
                                        GPA: <strong className="text-slate-700 dark:text-slate-300">{typeof selectedPlan.student?.gpa === 'number' ? selectedPlan.student.gpa.toFixed(2) : '—'}</strong> · Standing: <span className="uppercase font-semibold text-emerald-700 dark:text-emerald-400">{selectedPlan.student?.academicStanding || 'Good'}</span>
                                    </div>
                                </div>

                                <div className="rounded-xl border border-slate-200 dark:border-border bg-slate-50/60 dark:bg-muted/20 p-3.5 space-y-1">
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                                        Plan Requirements
                                    </span>
                                    <div className="font-bold text-sm text-[#364B62] dark:text-blue-300">
                                        {selectedPlan.courseCount} Courses · {selectedPlan.totalCreditHours} Credit Hours
                                    </div>
                                    <div className="text-slate-500 text-[11px]">
                                        Submitted by: <strong className="text-slate-700 dark:text-slate-300">{selectedPlan.advisor?.fullName || 'Advisor'}</strong> ({selectedPlan.advisor?.gucEmail})
                                    </div>
                                </div>
                            </div>

                            {/* 2. Scheduled Course Assignments Breakdown */}
                            <div className="space-y-2 pt-1">
                                <div className="flex items-center justify-between">
                                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-muted-foreground">
                                        Planned Course Schedule
                                    </span>
                                    <span className="text-[11px] text-slate-400">
                                        1-Year Degree Completion Path
                                    </span>
                                </div>

                                <div className="space-y-2.5">
                                    {(() => {
                                        const assignments = selectedPlan.courseAssignments || [];
                                        if (assignments.length === 0) {
                                            return (
                                                <div className="p-4 text-center text-slate-400 border border-dashed rounded-xl">
                                                    No course assignments recorded.
                                                </div>
                                            );
                                        }

                                        // Group by term or exit exam
                                        const groups = {};
                                        assignments.forEach((a) => {
                                            let termLabel = "Unassigned Terms";
                                            if (a.fulfillmentType === "APPROVED_EXIT_EXAM") {
                                                termLabel = "Fulfill via Approved Exit Exam";
                                            } else if (a.targetAcademicTermId) {
                                                termLabel = `${a.targetAcademicTermId.season || ''} ${a.targetAcademicTermId.academicYear || ''}`.trim() || 'Scheduled Term';
                                            }
                                            if (!groups[termLabel]) groups[termLabel] = [];
                                            groups[termLabel].push(a);
                                        });

                                        return Object.entries(groups).map(([term, items]) => {
                                            const totalCr = items.reduce((sum, item) => sum + (item.courseId?.creditHours || 0), 0);
                                            const isExit = term.includes("Exit Exam");
                                            return (
                                                <div key={term} className="rounded-xl border border-slate-200 dark:border-border overflow-hidden bg-white dark:bg-card">
                                                    <div className="px-3.5 py-2 bg-slate-50 dark:bg-muted/40 border-b border-slate-200 dark:border-border flex items-center justify-between">
                                                        <span className="font-bold text-xs text-slate-800 dark:text-foreground">
                                                            {term}
                                                        </span>
                                                        <span className="text-[11px] font-semibold text-slate-500">
                                                            {items.length} course{items.length === 1 ? '' : 's'} · {totalCr} Cr.
                                                        </span>
                                                    </div>
                                                    <div className="divide-y divide-slate-100 dark:divide-border/60">
                                                        {items.map((item, idx) => (
                                                            <div key={idx} className="px-3.5 py-2.5 flex items-center justify-between hover:bg-slate-50/50">
                                                                <div>
                                                                    <span className="font-bold text-[#364B62] dark:text-blue-300 mr-2">
                                                                        {item.courseId?.courseCode || 'Course'}
                                                                    </span>
                                                                    <span className="text-slate-700 dark:text-slate-300">
                                                                        {item.courseId?.name || ''}
                                                                    </span>
                                                                </div>
                                                                <Badge variant="outline" className="text-[10px] font-mono shrink-0">
                                                                    {item.courseId?.creditHours || 0} Cr.
                                                                </Badge>
                                                            </div>
                                                        ))}
                                                    </div>
                                                </div>
                                            );
                                        });
                                    })()}
                                </div>
                            </div>

                            {/* 3. Decision Selection (for coordinators) */}
                            {isCoordinator && selectedPlan.status === 'SUBMITTED' && (
                                <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-border">
                                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-muted-foreground block">
                                        Coordinator Review Decision
                                    </span>
                                    <div className="grid grid-cols-2 gap-2.5">
                                        <button
                                            type="button"
                                            onClick={() => handleSelectDecision('ACCEPTED')}
                                            className={`p-3 rounded-xl border-2 text-left transition-all flex items-start gap-2.5 ${
                                                decisionAction === 'ACCEPTED'
                                                    ? 'border-emerald-600 bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-950 dark:text-emerald-100 shadow-2xs'
                                                    : 'border-slate-200 dark:border-border bg-white dark:bg-card text-slate-600 dark:text-muted-foreground hover:bg-slate-50'
                                            }`}
                                        >
                                            <div
                                                className={`size-4 rounded-full border-2 flex items-center justify-center shrink-0 mt-0.5 ${
                                                    decisionAction === 'ACCEPTED'
                                                        ? 'border-emerald-600 bg-emerald-600 text-white'
                                                        : 'border-slate-300'
                                                }`}
                                            >
                                                {decisionAction === 'ACCEPTED' && <div className="size-1.5 rounded-full bg-white" />}
                                            </div>
                                            <div>
                                                <div className="font-bold text-xs text-slate-900 dark:text-foreground">
                                                    Accept Plan
                                                </div>
                                                <div className="text-[10px] text-slate-500 dark:text-muted-foreground leading-tight mt-0.5">
                                                    Confirm degree completion within 1 year
                                                </div>
                                            </div>
                                        </button>

                                        <button
                                            type="button"
                                            onClick={() => handleSelectDecision('REJECTED')}
                                            className={`p-3 rounded-xl border-2 text-left transition-all flex items-start gap-2.5 ${
                                                decisionAction === 'REJECTED'
                                                    ? 'border-red-600 bg-red-50/80 dark:bg-red-950/40 text-red-950 dark:text-red-100 shadow-2xs'
                                                    : 'border-slate-200 dark:border-border bg-white dark:bg-card text-slate-600 dark:text-muted-foreground hover:bg-slate-50'
                                            }`}
                                        >
                                            <div
                                                className={`size-4 rounded-full border-2 flex items-center justify-center shrink-0 mt-0.5 ${
                                                    decisionAction === 'REJECTED'
                                                        ? 'border-red-600 bg-red-600 text-white'
                                                        : 'border-slate-300'
                                                }`}
                                            >
                                                {decisionAction === 'REJECTED' && <div className="size-1.5 rounded-full bg-white" />}
                                            </div>
                                            <div>
                                                <div className="font-bold text-xs text-slate-900 dark:text-foreground">
                                                    Return for Correction
                                                </div>
                                                <div className="text-[10px] text-slate-500 dark:text-muted-foreground leading-tight mt-0.5">
                                                    Revert to private draft with feedback
                                                </div>
                                            </div>
                                        </button>
                                    </div>

                                    {decisionAction && (
                                        <div className="space-y-1.5 pt-1">
                                            <div className="flex items-center justify-between">
                                                <label className="text-xs font-bold text-slate-900 dark:text-foreground flex items-center gap-1">
                                                    Coordinator Response Note
                                                    <span className="text-red-500 font-bold">*</span>
                                                </label>
                                                <span className="text-[10px] text-slate-400">
                                                    {decisionAction === 'ACCEPTED' ? 'Records completion audit confirmation' : 'Explains required changes to advisor'}
                                                </span>
                                            </div>
                                            <textarea
                                                rows={3}
                                                value={responseNote}
                                                onChange={(e) => setResponseNote(e.target.value)}
                                                placeholder={
                                                    decisionAction === 'ACCEPTED'
                                                        ? 'Enter confirmation note confirming 1-year graduation viability...'
                                                        : 'Enter required corrections explaining needed changes to the advisor...'
                                                }
                                                className="w-full rounded-xl border border-slate-300 dark:border-input bg-white dark:bg-background px-3 py-2.5 text-xs text-slate-900 dark:text-foreground placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#364B62] focus:border-transparent transition-all shadow-2xs"
                                            />
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>

                        {/* ── FOOTER ACTIONS ── */}
                        <div className="p-4 bg-slate-50/80 dark:bg-muted/30 border-t border-slate-100 dark:border-border flex items-center justify-end gap-2.5">
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setSelectedPlan(null)}
                                disabled={submitting}
                                className="text-slate-700 hover:bg-slate-100"
                            >
                                Close
                            </Button>

                            {isCoordinator && selectedPlan.status === 'SUBMITTED' && decisionAction && (
                                <Button
                                    type="button"
                                    size="sm"
                                    disabled={submitting || !responseNote.trim()}
                                    onClick={handleConfirmDecision}
                                    className={`font-semibold shadow-xs gap-1.5 ${
                                        decisionAction === 'ACCEPTED'
                                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                            : 'bg-red-600 hover:bg-red-700 text-white'
                                    }`}
                                >
                                    {submitting && <RefreshCw className="size-3.5 animate-spin" />}
                                    {decisionAction === 'ACCEPTED' ? 'Confirm Acceptance' : 'Confirm Return to Draft'}
                                </Button>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </main>
    );
}

export default CoordinatorGraduationPlansPage;
