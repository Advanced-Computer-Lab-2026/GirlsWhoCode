import { useEffect, useState, useMemo } from 'react';
import {
    FileCheck2,
    Clock,
    CheckCircle2,
    XCircle,
    Search,
    RefreshCw,
    AlertCircle,
    MessageSquare,
    Calendar,
    User,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import PageLoadingFallback from '@/components/shared/PageLoadingFallback.jsx';
import { getExitExamRequests } from '../api/exitExam.js';

function formatDate(dateVal) {
    if (!dateVal) return '—';
    return new Date(dateVal).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
    });
}

const STATUS_BADGES = {
    PENDING: {
        label: 'Pending Review',
        className: 'bg-amber-100 text-amber-800 border-amber-200 hover:bg-amber-100',
        Icon: Clock,
    },
    APPROVED: {
        label: 'Approved',
        className: 'bg-emerald-100 text-emerald-800 border-emerald-200 hover:bg-emerald-100',
        Icon: CheckCircle2,
    },
    REJECTED: {
        label: 'Rejected',
        className: 'bg-rose-100 text-rose-800 border-rose-200 hover:bg-rose-100',
        Icon: XCircle,
    },
};

export function StudentExitExamsPage() {
    const [loading, setLoading] = useState(true);
    const [requests, setRequests] = useState([]);
    const [error, setError] = useState(null);
    const [statusFilter, setStatusFilter] = useState('ALL');
    const [searchTerm, setSearchTerm] = useState('');

    const fetchRequests = () => {
        setLoading(true);
        setError(null);
        getExitExamRequests()
            .then((data) => {
                setRequests(Array.isArray(data) ? data : []);
                setLoading(false);
            })
            .catch((err) => {
                setError(
                    err.response?.data?.error?.message ||
                        'Failed to load your exit-exam requests.'
                );
                setLoading(false);
            });
    };

    useEffect(() => {
        fetchRequests();
    }, []);

    const counts = useMemo(() => {
        const result = { ALL: requests.length, PENDING: 0, APPROVED: 0, REJECTED: 0 };
        requests.forEach((r) => {
            if (r.status in result) {
                result[r.status] += 1;
            }
        });
        return result;
    }, [requests]);

    const filteredRequests = useMemo(() => {
        return requests.filter((r) => {
            if (statusFilter !== 'ALL' && r.status !== statusFilter) {
                return false;
            }
            if (searchTerm.trim()) {
                const q = searchTerm.toLowerCase();
                const courseCode = r.course?.courseCode?.toLowerCase() || '';
                const courseName = r.course?.name?.toLowerCase() || '';
                const advisorName = r.requestedByAdvisor?.fullName?.toLowerCase() || '';
                const reason = r.reason?.toLowerCase() || '';
                const note = r.responseNote?.toLowerCase() || '';
                if (
                    !courseCode.includes(q) &&
                    !courseName.includes(q) &&
                    !advisorName.includes(q) &&
                    !reason.includes(q) &&
                    !note.includes(q)
                ) {
                    return false;
                }
            }
            return true;
        });
    }, [requests, statusFilter, searchTerm]);

    return (
        <div className="space-y-6 max-w-5xl mx-auto">
            {/* Page Header */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b pb-5">
                <div className="space-y-1">
                    <div className="flex items-center gap-2.5">
                        <FileCheck2 className="size-6 text-primary" />
                        <h1 className="text-2xl font-bold tracking-tight text-foreground">
                            My Exit-Exam Requests
                        </h1>
                    </div>
                    <p className="text-sm text-muted-foreground">
                        Track the status and coordinator decision for exit-exam requests submitted on your behalf.
                    </p>
                </div>

                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={fetchRequests}
                    disabled={loading}
                >
                    <RefreshCw className={`size-4 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
                    Refresh
                </Button>
            </div>

            {/* Summary Stat Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                    { key: 'ALL', label: 'All Requests', count: counts.ALL },
                    { key: 'PENDING', label: 'Pending', count: counts.PENDING },
                    { key: 'APPROVED', label: 'Approved', count: counts.APPROVED },
                    { key: 'REJECTED', label: 'Rejected', count: counts.REJECTED },
                ].map((tab) => {
                    const active = statusFilter === tab.key;
                    return (
                        <button
                            key={tab.key}
                            type="button"
                            onClick={() => setStatusFilter(tab.key)}
                            className={`rounded-lg border p-3.5 text-left transition-all ${
                                active
                                    ? 'border-primary bg-primary/5 ring-1 ring-primary/30'
                                    : 'border-border bg-card hover:border-primary/40'
                            }`}
                        >
                            <div className="text-xs font-medium text-muted-foreground">
                                {tab.label}
                            </div>
                            <div className="text-2xl font-bold text-foreground mt-1">
                                {tab.count}
                            </div>
                        </button>
                    );
                })}
            </div>

            {/* Search Bar */}
            <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                    <input
                        type="text"
                        placeholder="Search by course code, course name, advisor, reason, or coordinator note..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full rounded-md border border-input bg-background pl-9 pr-4 py-2 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    />
                </div>
                {(searchTerm || statusFilter !== 'ALL') && (
                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                            setSearchTerm('');
                            setStatusFilter('ALL');
                        }}
                    >
                        Clear Filters
                    </Button>
                )}
            </div>

            {/* Requests List */}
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
                <Card className="p-10 text-center space-y-3">
                    <FileCheck2 className="mx-auto size-10 text-muted-foreground/50" />
                    <h2 className="text-base font-semibold text-foreground">
                        No Exit-Exam Requests Found
                    </h2>
                    <p className="text-sm text-muted-foreground max-w-md mx-auto">
                        {searchTerm || statusFilter !== 'ALL'
                            ? 'No exit-exam requests match your current filters.'
                            : 'No exit-exam requests have been submitted for you yet.'}
                    </p>
                </Card>
            ) : (
                <div className="space-y-4">
                    {filteredRequests.map((req) => {
                        const statusInfo = STATUS_BADGES[req.status] || STATUS_BADGES.PENDING;
                        const StatusIcon = statusInfo.Icon;

                        return (
                            <Card key={req._id} className="p-5 space-y-4">
                                {/* Top Row */}
                                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b pb-3">
                                    <div className="space-y-1">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <Badge variant="outline" className="font-mono text-xs">
                                                {req.course?.courseCode || 'COURSE'}
                                            </Badge>
                                            <span className="font-bold text-foreground text-base">
                                                {req.course?.name || 'Course'}
                                            </span>
                                            {req.course?.creditHours != null && (
                                                <Badge variant="secondary" className="text-xs">
                                                    {req.course.creditHours} Cr.
                                                </Badge>
                                            )}
                                        </div>
                                        <div className="text-xs text-muted-foreground flex items-center gap-4 flex-wrap">
                                            <span className="flex items-center gap-1">
                                                <User className="size-3.5" />
                                                Requested by{' '}
                                                <strong className="text-foreground">
                                                    {req.requestedByAdvisor?.fullName || 'Advisor'}
                                                </strong>
                                            </span>
                                            <span className="flex items-center gap-1">
                                                <Calendar className="size-3.5" />
                                                Submitted {formatDate(req.submittedAt)}
                                            </span>
                                        </div>
                                    </div>

                                    <Badge className={statusInfo.className}>
                                        <StatusIcon className="size-3.5 mr-1" />
                                        {statusInfo.label}
                                    </Badge>
                                </div>

                                {/* Justification / Reason */}
                                <div className="space-y-1 text-sm">
                                    <div className="text-xs font-medium text-muted-foreground">
                                        Advisor Request Reason
                                    </div>
                                    <p className="text-foreground whitespace-pre-wrap">
                                        {req.reason || '—'}
                                    </p>
                                </div>

                                {/* Coordinator Response */}
                                {req.status === 'PENDING' ? (
                                    <div className="rounded-md bg-muted/50 border p-3 text-xs text-muted-foreground flex items-center gap-2">
                                        <Clock className="size-4 text-amber-600 shrink-0" />
                                        <span>
                                            This request is awaiting review from the advising coordinator.
                                        </span>
                                    </div>
                                ) : (
                                    <div
                                        className={`rounded-md border p-3.5 text-sm space-y-1.5 ${
                                            req.status === 'APPROVED'
                                                ? 'bg-emerald-50/70 border-emerald-200'
                                                : 'bg-rose-50/70 border-rose-200'
                                        }`}
                                    >
                                        <div className="flex items-center justify-between gap-2 flex-wrap text-xs font-semibold">
                                            <span className="flex items-center gap-1.5">
                                                <MessageSquare className="size-3.5" />
                                                Coordinator Response
                                                {req.respondedByUser?.fullName
                                                    ? ` (${req.respondedByUser.fullName})`
                                                    : ''}
                                            </span>
                                            <span className="font-normal text-muted-foreground">
                                                {formatDate(req.respondedAt)}
                                            </span>
                                        </div>
                                        <p className="text-foreground whitespace-pre-wrap">
                                            {req.responseNote || 'No response note provided.'}
                                        </p>
                                    </div>
                                )}
                            </Card>
                        );
                    })}
                </div>
            )}
        </div>
    );
}

export default StudentExitExamsPage;
