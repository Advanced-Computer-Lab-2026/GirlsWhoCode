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
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import PageLoadingFallback from '@/components/shared/PageLoadingFallback.jsx';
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
    const [responseNote, setResponseNote] = useState('');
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
        setResponseNote(
            decision === 'APPROVED'
                ? 'Approved. Student may fulfill this remaining requirement via exit exam.'
                : 'Rejected. Course must be placed in a valid upcoming academic term.'
        );
        setDecisionError(null);
    };

    const handleConfirmDecision = async () => {
        if (!activeDecision) return;
        if (!responseNote.trim()) {
            setDecisionError('A response note is required when deciding an exit-exam request.');
            return;
        }

        try {
            setSubmitting(true);
            setDecisionError(null);
            const res = await decideExitExamRequest(activeDecision.request._id, {
                decision: activeDecision.decision,
                responseNote: responseNote.trim(),
            });

            // Update in local state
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
    };

    return (
        <main className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6">
            {/* Reversible Back Navigation (Above Header) */}
            <div>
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
            </div>

            {/* Header Title & Actions */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b pb-4">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
                        <FileCheck2 className="size-6 text-primary" />
                        Exit-Exam Requests
                    </h1>
                    <p className="text-sm text-muted-foreground mt-0.5">
                        Review advisor requests for advising students with failed courses preventing degree completion.
                    </p>
                </div>

                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={fetchRequests}
                    disabled={loading}
                    className="gap-1.5 self-start sm:self-auto"
                >
                    <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} />
                    Refresh
                </Button>
            </div>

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

            {/* Quick Metrics / Tabs */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Card
                    onClick={() => setStatusFilter('ALL')}
                    className={`cursor-pointer p-4 transition-all hover:border-primary/50 ${
                        statusFilter === 'ALL' ? 'border-primary ring-2 ring-primary/20 bg-primary/5' : ''
                    }`}
                >
                    <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        All Requests
                    </div>
                    <div className="mt-1 text-2xl font-bold text-foreground">{stats.total}</div>
                </Card>

                <Card
                    onClick={() => setStatusFilter('PENDING')}
                    className={`cursor-pointer p-4 transition-all hover:border-amber-500/50 ${
                        statusFilter === 'PENDING'
                            ? 'border-amber-500 ring-2 ring-amber-500/20 bg-amber-500/5'
                            : ''
                    }`}
                >
                    <div className="text-xs font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400 flex items-center justify-between">
                        <span>Pending Review</span>
                        <Clock className="size-4" />
                    </div>
                    <div className="mt-1 text-2xl font-bold text-amber-700 dark:text-amber-300">
                        {stats.pending}
                    </div>
                </Card>

                <Card
                    onClick={() => setStatusFilter('APPROVED')}
                    className={`cursor-pointer p-4 transition-all hover:border-emerald-500/50 ${
                        statusFilter === 'APPROVED'
                            ? 'border-emerald-500 ring-2 ring-emerald-500/20 bg-emerald-500/5'
                            : ''
                    }`}
                >
                    <div className="text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center justify-between">
                        <span>Approved</span>
                        <CheckCircle2 className="size-4" />
                    </div>
                    <div className="mt-1 text-2xl font-bold text-emerald-700 dark:text-emerald-300">
                        {stats.approved}
                    </div>
                </Card>

                <Card
                    onClick={() => setStatusFilter('REJECTED')}
                    className={`cursor-pointer p-4 transition-all hover:border-red-500/50 ${
                        statusFilter === 'REJECTED'
                            ? 'border-red-500 ring-2 ring-red-500/20 bg-red-500/5'
                            : ''
                    }`}
                >
                    <div className="text-xs font-semibold uppercase tracking-wider text-red-600 dark:text-red-400 flex items-center justify-between">
                        <span>Rejected</span>
                        <XCircle className="size-4" />
                    </div>
                    <div className="mt-1 text-2xl font-bold text-red-700 dark:text-red-300">
                        {stats.rejected}
                    </div>
                </Card>
            </div>

            {/* Search Filter Bar */}
            <div className="flex flex-col sm:flex-row gap-3">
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
                {searchTerm && (
                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setSearchTerm('')}
                    >
                        Clear Search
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
                <Card className="p-12 text-center space-y-3">
                    <FileCheck2 className="mx-auto size-10 text-muted-foreground/50" />
                    <h3 className="text-base font-semibold text-foreground">No Exit-Exam Requests Found</h3>
                    <p className="text-sm text-muted-foreground max-w-md mx-auto">
                        {searchTerm || statusFilter !== 'ALL'
                            ? 'No requests match your current filters. Try resetting the status or search term.'
                            : 'There are currently no exit-exam requests submitted by advisors.'}
                    </p>
                </Card>
            ) : (
                <div className="space-y-4">
                    {filteredRequests.map((req) => (
                        <Card key={req._id} className="p-5 space-y-4 hover:border-primary/30 transition-all">
                            {/* Card Top Row */}
                            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b pb-3">
                                <div className="space-y-1">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <span className="font-bold text-foreground text-base">
                                            {req.student?.fullName || 'Student'}
                                        </span>
                                        <Badge variant="outline" className="font-mono text-xs">
                                            {req.student?.studentNumber || '—'}
                                        </Badge>
                                        <Badge variant="secondary" className="text-xs">
                                            {req.student?.major} · Sem {req.student?.currentSemester}
                                        </Badge>
                                        <span className="text-xs text-muted-foreground">
                                            GPA: {typeof req.student?.gpa === 'number' ? req.student.gpa.toFixed(2) : '—'}
                                        </span>
                                    </div>
                                    <div className="text-xs text-muted-foreground flex items-center gap-3">
                                        <span>
                                            Requested by Advisor: <strong className="text-foreground">{req.requestedByAdvisor?.fullName || 'Advisor'}</strong>
                                        </span>
                                        <span>•</span>
                                        <span>
                                            Submitted: {new Date(req.submittedAt).toLocaleDateString()}
                                        </span>
                                    </div>
                                </div>

                                <div>
                                    {req.status === 'PENDING' && (
                                        <Badge className="bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30 gap-1">
                                            <Clock className="size-3" />
                                            Pending Coordinator Review
                                        </Badge>
                                    )}
                                    {req.status === 'APPROVED' && (
                                        <Badge className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 gap-1">
                                            <CheckCircle2 className="size-3" />
                                            Approved
                                        </Badge>
                                    )}
                                    {req.status === 'REJECTED' && (
                                        <Badge className="bg-red-500/10 text-red-700 dark:text-red-300 border-red-500/30 gap-1">
                                            <XCircle className="size-3" />
                                            Rejected
                                        </Badge>
                                    )}
                                </div>
                            </div>

                            {/* Course & Reason Details */}
                            <div className="grid gap-4 md:grid-cols-2">
                                <div className="rounded-lg bg-muted/40 p-3.5 space-y-1.5 border">
                                    <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                                        <BookOpen className="size-3.5 text-primary" />
                                        Course to be Replaced via Exit Exam
                                    </div>
                                    <div className="font-semibold text-foreground text-sm">
                                        {req.course?.courseCode} — {req.course?.name}
                                    </div>
                                    <div className="text-xs text-muted-foreground">
                                        {req.course?.creditHours} Credit Hours
                                    </div>
                                </div>

                                <div className="rounded-lg bg-muted/40 p-3.5 space-y-1.5 border">
                                    <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                                        <MessageSquare className="size-3.5 text-primary" />
                                        Advisor's Justification
                                    </div>
                                    <p className="text-xs text-foreground italic">
                                        "{req.reason}"
                                    </p>
                                </div>
                            </div>

                            {/* Response Note (if decided) */}
                            {req.responseNote && (
                                <div
                                    className={`rounded-lg p-3.5 text-xs space-y-1 border ${
                                        req.status === 'APPROVED'
                                            ? 'bg-emerald-500/5 border-emerald-500/20 text-emerald-900 dark:text-emerald-200'
                                            : 'bg-red-500/5 border-red-500/20 text-red-900 dark:text-red-200'
                                    }`}
                                >
                                    <div className="font-semibold flex items-center gap-1.5">
                                        <span>Coordinator Response Note</span>
                                        <span className="text-muted-foreground font-normal">
                                            ({req.respondedByUser?.fullName || 'Coordinator'} on{' '}
                                            {req.respondedAt ? new Date(req.respondedAt).toLocaleDateString() : '—'})
                                        </span>
                                    </div>
                                    <p className="italic font-normal">"{req.responseNote}"</p>
                                </div>
                            )}

                            {/* Coordinator Action Buttons */}
                            {req.status === 'PENDING' && (
                                <div className="flex items-center justify-end gap-2 pt-2 border-t">
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() => handleOpenDecision(req, 'REJECTED')}
                                        className="text-red-600 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/30 gap-1.5"
                                    >
                                        <XCircle className="size-4" />
                                        Reject Request
                                    </Button>
                                    <Button
                                        type="button"
                                        size="sm"
                                        onClick={() => handleOpenDecision(req, 'APPROVED')}
                                        className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
                                    >
                                        <CheckCircle2 className="size-4" />
                                        Approve Request
                                    </Button>
                                </div>
                            )}
                        </Card>
                    ))}
                </div>
            )}

            {/* Decision Dialog Modal */}
            {activeDecision && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
                    <Card className="w-full max-w-lg p-6 space-y-5 shadow-xl animate-in fade-in zoom-in-95 duration-150">
                        <div className="space-y-1.5 border-b pb-3">
                            <h3 className="text-lg font-bold text-foreground flex items-center gap-2">
                                {activeDecision.decision === 'APPROVED' ? (
                                    <>
                                        <CheckCircle2 className="size-5 text-emerald-600" />
                                        Approve Exit-Exam Request
                                    </>
                                ) : (
                                    <>
                                        <XCircle className="size-5 text-red-600" />
                                        Reject Exit-Exam Request
                                    </>
                                )}
                            </h3>
                            <p className="text-xs text-muted-foreground">
                                For {activeDecision.request.student?.fullName} ({activeDecision.request.student?.studentNumber}) —{' '}
                                <strong>{activeDecision.request.course?.courseCode}</strong>
                            </p>
                        </div>

                        {decisionError && (
                            <div className="rounded-md bg-destructive/10 border border-destructive/30 p-3 text-xs text-destructive">
                                {decisionError}
                            </div>
                        )}

                        <div className="space-y-2">
                            <label className="text-xs font-semibold text-foreground flex items-center justify-between">
                                <span>Coordinator Response Note (Required)</span>
                                <span className="text-muted-foreground font-normal">Explains decision to Advisor</span>
                            </label>
                            <textarea
                                rows={3}
                                value={responseNote}
                                onChange={(e) => setResponseNote(e.target.value)}
                                placeholder="Enter response note explaining reason for approval or rejection..."
                                className="w-full rounded-md border border-input bg-background p-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            />
                        </div>

                        <div className="flex items-center justify-end gap-2 pt-2 border-t">
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setActiveDecision(null)}
                                disabled={submitting}
                            >
                                Cancel
                            </Button>
                            <Button
                                type="button"
                                size="sm"
                                disabled={submitting || !responseNote.trim()}
                                onClick={handleConfirmDecision}
                                className={
                                    activeDecision.decision === 'APPROVED'
                                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5'
                                        : 'bg-red-600 hover:bg-red-700 text-white gap-1.5'
                                }
                            >
                                {submitting && <RefreshCw className="size-3.5 animate-spin" />}
                                {activeDecision.decision === 'APPROVED'
                                    ? 'Confirm Approval'
                                    : 'Confirm Rejection'}
                            </Button>
                        </div>
                    </Card>
                </div>
            )}
        </main>
    );
}
export default CoordinatorExitExamsPage;
