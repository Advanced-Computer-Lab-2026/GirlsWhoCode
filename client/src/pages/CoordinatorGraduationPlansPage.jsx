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
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import PageLoadingFallback from '@/components/shared/PageLoadingFallback.jsx';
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
            {/* Reversible Back Navigation (Above Header) */}
            <div>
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
            </div>

            {/* Header Title & Actions */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b pb-4">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
                        <GraduationCap className="size-6 text-primary" />
                        Submitted Graduation Plans
                    </h1>
                    <p className="text-sm text-muted-foreground mt-0.5">
                        {isCoordinator
                            ? 'Review finalized graduation plans submitted by advisors, verify degree completion within one year, and accept or return for correction.'
                            : 'Track finalized graduation plans you submitted for your advising students, monitor coordinator decisions, and review feedback.'}
                    </p>
                </div>

                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={fetchPlans}
                    disabled={loading}
                    className="gap-1.5 self-start sm:self-auto"
                >
                    <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} />
                    Refresh
                </Button>
            </div>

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

            {/* Metrics & Filter Tabs */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <Card
                    onClick={() => setStatusFilter('ALL')}
                    className={`cursor-pointer p-4 transition-all hover:border-primary/50 ${
                        statusFilter === 'ALL' ? 'border-primary ring-2 ring-primary/20 bg-primary/5' : ''
                    }`}
                >
                    <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        All Submitted Plans
                    </div>
                    <div className="mt-1 text-2xl font-bold text-foreground">{stats.total}</div>
                </Card>

                <Card
                    onClick={() => setStatusFilter('SUBMITTED')}
                    className={`cursor-pointer p-4 transition-all hover:border-amber-500/50 ${
                        statusFilter === 'SUBMITTED'
                            ? 'border-amber-500 ring-2 ring-amber-500/20 bg-amber-500/5'
                            : ''
                    }`}
                >
                    <div className="text-xs font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400 flex items-center justify-between">
                        <span>Awaiting Decision</span>
                        <Clock className="size-4" />
                    </div>
                    <div className="mt-1 text-2xl font-bold text-amber-700 dark:text-amber-300">
                        {stats.pending}
                    </div>
                </Card>

                <Card
                    onClick={() => setStatusFilter('ACCEPTED')}
                    className={`cursor-pointer p-4 transition-all hover:border-emerald-500/50 ${
                        statusFilter === 'ACCEPTED'
                            ? 'border-emerald-500 ring-2 ring-emerald-500/20 bg-emerald-500/5'
                            : ''
                    }`}
                >
                    <div className="text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center justify-between">
                        <span>Accepted</span>
                        <CheckCircle2 className="size-4" />
                    </div>
                    <div className="mt-1 text-2xl font-bold text-emerald-700 dark:text-emerald-300">
                        {stats.accepted}
                    </div>
                </Card>
            </div>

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
                <Card className="p-12 text-center space-y-3">
                    <GraduationCap className="mx-auto size-10 text-muted-foreground/50" />
                    <h3 className="text-base font-semibold text-foreground">No Submitted Graduation Plans Found</h3>
                    <p className="text-sm text-muted-foreground max-w-md mx-auto">
                        {hasActiveFilters
                            ? 'No submitted plans match your current filters.'
                            : isCoordinator
                            ? 'There are currently no graduation plans awaiting coordinator review.'
                            : 'You have not submitted any graduation plans for your advising students yet.'}
                    </p>
                </Card>
            ) : (
                <div className="space-y-4">
                    {filteredPlans.map((plan) => (
                        <Card key={plan._id} className="p-5 space-y-4 hover:border-primary/30 transition-all">
                            {/* Card Top Row */}
                            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b pb-3">
                                <div className="space-y-1">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <span className="font-bold text-foreground text-base">
                                            {plan.student?.fullName || 'Student'}
                                        </span>
                                        <Badge variant="outline" className="font-mono text-xs">
                                            {plan.student?.studentNumber || '—'}
                                        </Badge>
                                        <Badge variant="secondary" className="text-xs">
                                            {plan.student?.major} · Sem {plan.student?.currentSemester}
                                        </Badge>
                                        <span className="text-xs text-muted-foreground">
                                            GPA: {typeof plan.student?.gpa === 'number' ? plan.student.gpa.toFixed(2) : '—'}
                                        </span>
                                    </div>
                                    <div className="text-xs text-muted-foreground flex items-center gap-3">
                                        <span>
                                            Submitted by: <strong className="text-foreground">{plan.advisor?.fullName || 'Advisor'}</strong> ({plan.advisor?.gucEmail})
                                        </span>
                                        <span>•</span>
                                        <span>
                                            Submitted Date: {plan.submittedAt ? new Date(plan.submittedAt).toLocaleDateString() : '—'}
                                        </span>
                                    </div>
                                </div>

                                <div className="flex items-center gap-2">
                                    {plan.status === 'SUBMITTED' ? (
                                        <Badge className="bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30 gap-1">
                                            <Clock className="size-3" />
                                            Awaiting Decision
                                        </Badge>
                                    ) : (
                                        <Badge className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 gap-1">
                                            <CheckCircle2 className="size-3" />
                                            Accepted
                                        </Badge>
                                    )}
                                </div>
                            </div>

                            {/* Plan Summary Stats */}
                            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
                                <div className="rounded-md bg-muted/40 p-2.5">
                                    <span className="text-muted-foreground block text-[11px]">Total Courses</span>
                                    <span className="font-semibold text-foreground text-sm">{plan.courseCount} courses</span>
                                </div>
                                <div className="rounded-md bg-muted/40 p-2.5">
                                    <span className="text-muted-foreground block text-[11px]">Total Credit Hours</span>
                                    <span className="font-semibold text-foreground text-sm">{plan.totalCreditHours} Cr.</span>
                                </div>
                                <div className="rounded-md bg-muted/40 p-2.5">
                                    <span className="text-muted-foreground block text-[11px]">Academic Standing</span>
                                    <span className="font-semibold text-foreground text-sm uppercase">{plan.student?.academicStanding || 'Good'}</span>
                                </div>
                                <div className="rounded-md bg-muted/40 p-2.5">
                                    <span className="text-muted-foreground block text-[11px]">Degree Faculty</span>
                                    <span className="font-semibold text-foreground text-sm">{plan.student?.faculty || 'MET'}</span>
                                </div>
                            </div>

                            {/* Response Note (if decided) */}
                            {plan.responseNote && (
                                <div className="rounded-md bg-emerald-500/5 border border-emerald-500/20 p-3 text-xs space-y-1">
                                    <div className="font-semibold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                                        <CheckCircle2 className="size-3.5" />
                                        Coordinator Acceptance Note
                                        <span className="text-muted-foreground font-normal">
                                            ({plan.respondedBy?.fullName || 'Coordinator'} on{' '}
                                            {plan.respondedAt ? new Date(plan.respondedAt).toLocaleDateString() : '—'})
                                        </span>
                                    </div>
                                    <p className="text-emerald-800 dark:text-emerald-300 italic">"{plan.responseNote}"</p>
                                </div>
                            )}

                            {/* Action Buttons */}
                            <div className="flex items-center justify-between pt-2 border-t">
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => navigate(`/advisor/students/${encodeURIComponent(plan.student?._id)}/graduation-plan`, { state: { from: isCoordinator ? '/coordinator/graduation-plans' : '/advisor/graduation-plans' } })}
                                    className="text-xs text-muted-foreground gap-1 hover:text-foreground"
                                >
                                    View Full Matrix Page
                                </Button>

                                <Button
                                    type="button"
                                    size="sm"
                                    onClick={() => handleOpenReview(plan)}
                                    className="gap-1.5"
                                >
                                    <Eye className="size-4" />
                                    {isCoordinator && plan.status === 'SUBMITTED' ? 'Review & Decide' : 'View Plan Details'}
                                </Button>
                            </div>
                        </Card>
                    ))}
                </div>
            )}

            {/* Plan Review & Decision Modal */}
            {selectedPlan && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs overflow-y-auto">
                    <Card className="w-full max-w-3xl max-h-[90vh] flex flex-col p-6 space-y-5 shadow-2xl animate-in fade-in zoom-in-95 duration-150">
                        {/* Modal Header */}
                        <div className="flex items-start justify-between border-b pb-3">
                            <div className="space-y-1">
                                <h3 className="text-lg font-bold text-foreground flex items-center gap-2">
                                    <GraduationCap className="size-5 text-primary" />
                                    {isCoordinator ? 'Review Graduation Plan' : 'Submitted Graduation Plan Details'}
                                </h3>
                                <p className="text-xs text-muted-foreground">
                                    Student: <strong>{selectedPlan.student?.fullName}</strong> ({selectedPlan.student?.studentNumber}) · Major: <strong>{selectedPlan.student?.major}</strong>
                                </p>
                            </div>
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => setSelectedPlan(null)}
                                className="h-8 w-8 p-0"
                            >
                                ✕
                            </Button>
                        </div>

                        {/* Error Message */}
                        {decisionError && (
                            <div className="rounded-md bg-destructive/10 border border-destructive/30 p-3 text-xs text-destructive">
                                {decisionError}
                            </div>
                        )}

                        {/* Assignments by Term */}
                        <div className="flex-1 overflow-y-auto space-y-4 pr-1">
                            <div className="rounded-md bg-muted/40 p-3 text-xs border space-y-1">
                                <div className="font-semibold text-foreground">Plan Overview</div>
                                <div className="text-muted-foreground">
                                    Submitted by Advisor: <strong>{selectedPlan.advisor?.fullName}</strong> ({selectedPlan.advisor?.gucEmail})
                                </div>
                                <div className="text-muted-foreground">
                                    Total Requirements: <strong>{selectedPlan.courseCount}</strong> courses · <strong>{selectedPlan.totalCreditHours}</strong> credit hours
                                </div>
                            </div>

                            <div className="space-y-2">
                                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                                    Scheduled Terms & Course Assignments
                                </h4>
                                <div className="divide-y divide-border border rounded-md overflow-hidden text-xs">
                                    {(selectedPlan.courseAssignments || []).map((assignment, idx) => (
                                        <div key={idx} className="p-3 flex items-center justify-between hover:bg-muted/20">
                                            <div className="space-y-0.5">
                                                <div className="font-semibold text-foreground">
                                                    {assignment.courseId?.courseCode} — {assignment.courseId?.name}
                                                </div>
                                                <div className="text-[11px] text-muted-foreground">
                                                    {assignment.courseId?.creditHours} Credit Hours
                                                </div>
                                            </div>

                                            <div>
                                                {assignment.fulfillmentType === 'APPROVED_EXIT_EXAM' ? (
                                                    <Badge className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 text-xs">
                                                        Fulfill via Approved Exit Exam
                                                    </Badge>
                                                ) : assignment.targetAcademicTermId ? (
                                                    <Badge variant="outline" className="text-xs font-mono">
                                                        {assignment.targetAcademicTermId.academicYear} · {assignment.targetAcademicTermId.season}
                                                    </Badge>
                                                ) : (
                                                    <Badge variant="destructive" className="text-xs">
                                                        Unassigned
                                                    </Badge>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* Decision Form (for coordinators reviewing pending plans) */}
                            {isCoordinator && selectedPlan.status === 'SUBMITTED' && (
                                <div className="space-y-3 pt-3 border-t">
                                    <label className="text-xs font-semibold text-foreground block">
                                        Coordinator Review Decision
                                    </label>
                                    <div className="flex gap-2">
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant={decisionAction === 'ACCEPTED' ? 'default' : 'outline'}
                                            onClick={() => handleSelectDecision('ACCEPTED')}
                                            className={decisionAction === 'ACCEPTED' ? 'bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5' : 'gap-1.5'}
                                        >
                                            <CheckCircle2 className="size-4" />
                                            Accept Plan (Confirm 1-Year Completion)
                                        </Button>
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant={decisionAction === 'REJECTED' ? 'default' : 'outline'}
                                            onClick={() => handleSelectDecision('REJECTED')}
                                            className={decisionAction === 'REJECTED' ? 'bg-red-600 hover:bg-red-700 text-white gap-1.5' : 'gap-1.5 text-red-600 hover:bg-red-50'}
                                        >
                                            <XCircle className="size-4" />
                                            Reject & Return as Private Draft
                                        </Button>
                                    </div>

                                    {decisionAction && (
                                        <div className="space-y-2 pt-2">
                                            <label className="text-xs font-semibold text-foreground flex items-center justify-between">
                                                <span>Coordinator Response Note (Required)</span>
                                                <span className="text-[11px] text-muted-foreground font-normal">
                                                    {decisionAction === 'ACCEPTED' ? 'Records completion confirmation' : 'Explains needed corrections to Advisor'}
                                                </span>
                                            </label>
                                            <textarea
                                                rows={3}
                                                value={responseNote}
                                                onChange={(e) => setResponseNote(e.target.value)}
                                                placeholder="Enter response note explaining reason for acceptance or corrections needed..."
                                                className="w-full rounded-md border border-input bg-background p-2.5 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                            />
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>

                        {/* Modal Footer */}
                        <div className="flex items-center justify-end gap-2 pt-3 border-t">
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setSelectedPlan(null)}
                                disabled={submitting}
                            >
                                Close
                            </Button>

                            {isCoordinator && selectedPlan.status === 'SUBMITTED' && decisionAction && (
                                <Button
                                    type="button"
                                    size="sm"
                                    disabled={submitting || !responseNote.trim()}
                                    onClick={handleConfirmDecision}
                                    className={
                                        decisionAction === 'ACCEPTED'
                                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5'
                                            : 'bg-red-600 hover:bg-red-700 text-white gap-1.5'
                                    }
                                >
                                    {submitting && <RefreshCw className="size-3.5 animate-spin" />}
                                    {decisionAction === 'ACCEPTED' ? 'Confirm Acceptance' : 'Confirm Return to Draft'}
                                </Button>
                            )}
                        </div>
                    </Card>
                </div>
            )}
        </main>
    );
}

export default CoordinatorGraduationPlansPage;
