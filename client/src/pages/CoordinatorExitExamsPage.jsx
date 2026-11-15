import { useEffect, useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    ArrowLeft,
    FileCheck2,
    CheckCircle2,
    XCircle,
    Clock,
    Search,
    RefreshCw,
    AlertCircle,
    User,
    BookOpen,
    MessageSquare,
    Eye,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import PageLoadingFallback from '@/components/shared/PageLoadingFallback.jsx';
import AdvisorPageHeader from '@/components/advising/AdvisorPageHeader.jsx';
import RequestDecisionDialog from '@/components/shared/RequestDecisionDialog.jsx';
import FilterResetEmptyState from '@/components/shared/FilterResetEmptyState.jsx';
import { getExitExamRequests, decideExitExamRequest } from '../api/exitExam.js';

export function CoordinatorExitExamsPage() {
    const navigate = useNavigate();

    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [requests, setRequests] = useState([]);
    const [error, setError] = useState(null);
    const [statusFilter, setStatusFilter] = useState('ALL');
    const [searchTerm, setSearchTerm] = useState('');
    const [feedback, setFeedback] = useState(null);

    // Decision modal state
    const [activeDecision, setActiveDecision] = useState(null); // { request, decision: 'APPROVED' | 'REJECTED' }
    const [decisionError, setDecisionError] = useState(null);

    const fetchRequests = () => {
        setLoading(true);
        setError(null);
        getExitExamRequests()
            .then((data) => {
                setRequests(Array.isArray(data) ? data : []);
                setLoading(false);
            })
            .catch((err) => {
                setError(err.response?.data?.error?.message || 'Failed to load exit-exam requests.');
                setLoading(false);
            });
    };

    useEffect(() => {
        fetchRequests();
    }, []);

    // Filtered requests
    const filteredRequests = useMemo(() => {
        return requests.filter((req) => {
            // Status match
            if (statusFilter !== 'ALL' && req.status !== statusFilter) {
                return false;
            }
            // Search query
            if (searchTerm.trim()) {
                const q = searchTerm.toLowerCase();
                const studentName = req.student?.fullName?.toLowerCase() || '';
                const studentNumber = req.student?.studentNumber?.toLowerCase() || '';
                const courseCode = req.course?.courseCode?.toLowerCase() || '';
                const courseName = req.course?.name?.toLowerCase() || '';
                const advisorName = req.requestedByAdvisor?.fullName?.toLowerCase() || '';

                if (
                    !studentName.includes(q) &&
                    !studentNumber.includes(q) &&
                    !courseCode.includes(q) &&
                    !courseName.includes(q) &&
                    !advisorName.includes(q)
                ) {
                    return false;
                }
            }
            return true;
        });
    }, [requests, statusFilter, searchTerm]);

    const stats = useMemo(() => {
        const pending = requests.filter((r) => r.status === 'PENDING').length;
        const approved = requests.filter((r) => r.status === 'APPROVED').length;
        const rejected = requests.filter((r) => r.status === 'REJECTED').length;
        return { pending, approved, rejected, total: requests.length };
    }, [requests]);

    const handleOpenDecision = (request, decision) => {
        setActiveDecision({ request, decision });
        setDecisionError(null);
    };

    return (
        <main className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
            {/* Advisor Page Header with Back Navigation & Refresh Action */}
            <AdvisorPageHeader
                eyebrow="COORDINATOR PORTAL"
                title="Exit-Exam Requests"
                description="Review advisor requests for advising students with failed courses preventing degree completion."
                action={
                    <div className="flex items-center gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => navigate('/coordinator/students')}
                            className="gap-1.5"
                        >
                            <ArrowLeft className="size-4" />
                            Back to Students
                        </Button>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={fetchRequests}
                            disabled={loading}
                            className="gap-1.5"
                        >
                            <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} />
                            Refresh
                        </Button>
                    </div>
                }
            />

            {/* Feedback Alerts */}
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

            {/* Clean Filter Toolbar (Card slop removed) */}
            <div className="flex flex-col sm:flex-row gap-3 bg-card p-3 rounded-xl border border-border shadow-xs">
                <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                    <input
                        type="text"
                        placeholder="Search by student name, ID (e.g. 64-10008), course code, or advisor..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full rounded-md border border-input bg-background pl-9 pr-4 py-2 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    />
                </div>
                <div className="w-full sm:w-64">
                    <select
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                        className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                        <option value="ALL">All Statuses ({stats.total})</option>
                        <option value="PENDING">Pending Review ({stats.pending})</option>
                        <option value="APPROVED">Approved ({stats.approved})</option>
                        <option value="REJECTED">Rejected ({stats.rejected})</option>
                    </select>
                </div>
                {(searchTerm || statusFilter !== 'ALL') && (
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                            setSearchTerm('');
                            setStatusFilter('ALL');
                        }}
                        className="self-center"
                    >
                        Reset Filters
                    </Button>
                )}
            </div>

            {/* Content Area */}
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
                        onClick={fetchRequests}
                        className="mt-4"
                    >
                        Try Again
                    </Button>
                </div>
            ) : filteredRequests.length === 0 ? (
                <div className="rounded-xl border border-border bg-card p-6">
                    <FilterResetEmptyState
                        title="No exit-exam requests found"
                        description={
                            searchTerm || statusFilter !== 'ALL'
                                ? "No requests match your current search and filter combination."
                                : "There are currently no exit-exam requests submitted by advisors."
                        }
                        onReset={
                            searchTerm || statusFilter !== 'ALL'
                                ? () => {
                                      setSearchTerm('');
                                      setStatusFilter('ALL');
                                  }
                                : undefined
                        }
                    />
                </div>
            ) : (
                <div className="rounded-xl border border-border bg-card overflow-hidden shadow-xs">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm border-collapse">
                            <thead>
                                <tr className="bg-muted/50 border-b border-border text-muted-foreground font-semibold text-xs">
                                    <th className="py-3 px-4">Student</th>
                                    <th className="py-3 px-4">Course to Replace</th>
                                    <th className="py-3 px-4">Advisor Justification</th>
                                    <th className="py-3 px-4">Submitted</th>
                                    <th className="py-3 px-4">Status</th>
                                    <th className="py-3 px-4 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border">
                                {filteredRequests.map((req) => (
                                    <tr key={req._id} className="hover:bg-muted/30 transition-colors">
                                        <td className="py-3.5 px-4">
                                            <div className="font-semibold text-foreground">
                                                {req.student?.fullName || 'Student'}
                                            </div>
                                            <div className="text-xs text-muted-foreground font-mono flex items-center gap-1.5 mt-0.5">
                                                <span>{req.student?.studentNumber || '—'}</span>
                                                <span>·</span>
                                                <span>{req.student?.major} Sem {req.student?.currentSemester}</span>
                                                <span>·</span>
                                                <span>GPA: {typeof req.student?.gpa === 'number' ? req.student.gpa.toFixed(2) : '—'}</span>
                                            </div>
                                        </td>
                                        <td className="py-3.5 px-4">
                                            <div className="font-semibold text-foreground">
                                                {req.course?.courseCode}
                                            </div>
                                            <div className="text-xs text-muted-foreground">
                                                {req.course?.name || ''} ({req.course?.creditHours || 0} Cr.)
                                            </div>
                                        </td>
                                        <td className="py-3.5 px-4 max-w-xs">
                                            <div className="text-xs text-foreground italic line-clamp-2">
                                                "{req.reason}"
                                            </div>
                                            <div className="text-[11px] text-muted-foreground mt-0.5">
                                                By {req.requestedByAdvisor?.fullName || 'Advisor'}
                                            </div>
                                        </td>
                                        <td className="py-3.5 px-4 text-xs text-muted-foreground whitespace-nowrap">
                                            {req.submittedAt ? new Date(req.submittedAt).toLocaleDateString() : '—'}
                                        </td>
                                        <td className="py-3.5 px-4 whitespace-nowrap">
                                            {req.status === 'PENDING' && (
                                                <Badge className="bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30 gap-1 text-xs">
                                                    <Clock className="size-3" />
                                                    Pending Review
                                                </Badge>
                                            )}
                                            {req.status === 'APPROVED' && (
                                                <Badge className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 gap-1 text-xs">
                                                    <CheckCircle2 className="size-3" />
                                                    Approved
                                                </Badge>
                                            )}
                                            {req.status === 'REJECTED' && (
                                                <Badge className="bg-red-500/10 text-red-700 dark:text-red-300 border-red-500/30 gap-1 text-xs">
                                                    <XCircle className="size-3" />
                                                    Rejected
                                                </Badge>
                                            )}
                                        </td>
                                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                                            {req.status === 'PENDING' ? (
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    onClick={() => handleOpenDecision(req, 'APPROVED')}
                                                    className="gap-1.5"
                                                >
                                                    <Eye className="size-3.5" />
                                                    View / Decide
                                                </Button>
                                            ) : (
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    size="sm"
                                                    onClick={() => handleOpenDecision(req, req.status)}
                                                    className="gap-1.5"
                                                >
                                                    View Note
                                                </Button>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* Reusable Request Decision Dialog Modal */}
            {activeDecision && (
                <RequestDecisionDialog
                    open={Boolean(activeDecision)}
                    decision={activeDecision.decision}
                    onDecisionChange={(newDec) => setActiveDecision((prev) => ({ ...prev, decision: newDec }))}
                    title={`${activeDecision.decision === 'APPROVED' ? 'Approve' : 'Reject'} Exit-Exam Request`}
                    description="Record an audited Coordinator decision for this exit-exam petition."
                    details={[
                        {
                            label: "Student",
                            value: (
                                <div>
                                    <div className="font-semibold">{activeDecision.request.student?.fullName || "Student"}</div>
                                    <div className="text-xs text-muted-foreground font-mono">
                                        {activeDecision.request.student?.studentNumber || "—"} · {activeDecision.request.student?.major} Sem {activeDecision.request.student?.currentSemester}
                                    </div>
                                </div>
                            ),
                        },
                        {
                            label: "Course",
                            value: (
                                <div>
                                    <span className="font-semibold">{activeDecision.request.course?.courseCode}</span>
                                    {activeDecision.request.course?.name && (
                                        <span className="text-muted-foreground text-xs ml-1.5">{activeDecision.request.course?.name}</span>
                                    )}
                                    <span className="text-xs text-muted-foreground block">{activeDecision.request.course?.creditHours} Credit Hours</span>
                                </div>
                            ),
                        },
                        { label: "Requested By", value: activeDecision.request.requestedByAdvisor?.fullName || "Advisor" },
                        { label: "Submitted", value: new Date(activeDecision.request.submittedAt).toLocaleDateString() },
                        { label: "Advisor Justification", value: `"${activeDecision.request.reason}"` },
                    ]}
                    noteLabel="Coordinator Response Note"
                    notePlaceholder="Enter response note explaining reason for approval or rejection..."
                    noteRequired={true}
                    loading={submitting}
                    error={decisionError}
                    onClose={() => setActiveDecision(null)}
                    onSubmit={async (note) => {
                        try {
                            setSubmitting(true);
                            setDecisionError(null);
                            const res = await decideExitExamRequest(activeDecision.request._id, {
                                decision: activeDecision.decision,
                                responseNote: note,
                            });

                            setRequests((prev) =>
                                prev.map((r) => (r._id === activeDecision.request._id ? res.data : r))
                            );

                            setFeedback({
                                type: 'success',
                                message: `Exit-exam request for ${activeDecision.request.course?.courseCode || 'course'} has been ${activeDecision.decision.toLowerCase()}.`,
                            });
                            setActiveDecision(null);
                        } catch (err) {
                            setDecisionError(err.response?.data?.error?.message || 'Failed to submit decision.');
                        } finally {
                            setSubmitting(false);
                        }
                    }}
                />
            )}
        </main>
    );
}
export default CoordinatorExitExamsPage;
