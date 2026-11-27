import { useMemo, useState } from 'react';
import { AlertCircle, ChevronDown, FileCheck2, RefreshCw, UserRoundCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { SkeletonRows } from '@/components/shared/ApprovedSkeletons.jsx';
import { getExitExamRequests } from '@/api/exitExam.js';
import { useAuth } from '@/context/useAuth';
import { revalidatingIdentity, useRevalidatingResource } from '@/features/advising-directory/useDirectoryResource.js';

const loadOwnExitExamRequests = (_key, signal) => getExitExamRequests(null, {}, { signal });

const STATUS_LABELS = {
    PENDING: 'Pending Coordinator review',
    APPROVED: 'Approved',
    REJECTED: 'Rejected',
};

function readableDate(value) {
    if (!value) return null;
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime())
        ? null
        : parsed.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Request history is independent of graduation-plan acceptance (Req 30). */
export function StudentExitExamRequestsSection({ plan = null, student = null, exitExamAssignments = [] }) {
    const { user } = useAuth();
    const [retry, setRetry] = useState(0);
    // Request history is display-only here; saved rows show while it revalidates.
    const history = useRevalidatingResource(loadOwnExitExamRequests, 'me', retry, {
        identity: revalidatingIdentity(user), resource: 'exit-exam-requests',
    });
    const loading = history.status === 'loading' || history.status === 'idle';
    const requests = useMemo(
        () => (history.status === 'success' && Array.isArray(history.value) ? history.value : []),
        [history.status, history.value],
    );
    const error = history.status === 'error'
        ? history.error?.response?.data?.error?.message || 'Could not load exit-exam requests.'
        : '';

    const counts = useMemo(() => requests.reduce((result, request) => {
        if (request.status === 'PENDING') result.pending += 1;
        return result;
    }, { pending: 0 }), [requests]);

    const requestIds = new Set(requests.map((request) => String(request._id)).filter(Boolean));
    // A plan assignment links to its request by exitExamRequestId, never by a displayed label.
    // Preserve unmatched accepted-plan arrangements rather than silently omitting them.
    const unmatchedAssignments = exitExamAssignments.filter((assignment) => {
        const id = assignment.exitExamRequestId?._id || assignment.exitExamRequestId;
        return !id || !requestIds.has(String(id));
    });
    const showPlan = plan?.status === 'ACCEPTED';
    const hasRequestHistory = requests.length > 0 || unmatchedAssignments.length > 0;

    return (
        <section id="exit-exam-requests" className="graduation-exam-requests" role="region" aria-labelledby="graduation-exam-requests-title">
            <div className="graduation-exam-requests__heading">
                <div>
                    <h2 id="graduation-exam-requests-title"><FileCheck2 size={18} aria-hidden="true" /> Plan approvals &amp; exit exams</h2>
                    <p>Coordinator decisions and alternative course arrangements.</p>
                </div>
            </div>
            {showPlan && (
                <details className="graduation-plan__approval graduation-exam-requests__plan">
                    <summary>
                        <span><UserRoundCheck size={17} aria-hidden="true" /> Graduation plan approval <Badge variant="outline" className="graduation-exam-requests__accepted">Accepted</Badge></span>
                        <ChevronDown size={17} aria-hidden="true" className="graduation-plan__approval-chevron" />
                    </summary>
                    <div className="graduation-plan__approval-content">
                        <div className="graduation-plan__approval-meta">
                            <div>
                                <span>Prepared by advisor</span>
                                <strong>{plan.createdByAdvisorId?.fullName || student?.assignedAdvisor?.fullName || 'Academic Advisor'}</strong>
                                {plan.submittedAt && <small>Submitted {readableDate(plan.submittedAt) || 'Date unavailable'}</small>}
                            </div>
                            <div>
                                <span>Accepted by coordinator</span>
                                <strong>{plan.respondedByUserId?.fullName || 'Advising Coordinator'}</strong>
                                {plan.respondedAt && <small>Accepted {readableDate(plan.respondedAt) || 'Date unavailable'}</small>}
                            </div>
                        </div>
                        {plan.responseNote && (
                            <div className="graduation-plan__coordinator-note">
                                <strong>Coordinator's note</strong>
                                <p>{plan.responseNote}</p>
                            </div>
                        )}
                    </div>
                </details>
            )}
            {(loading || error || hasRequestHistory) && (
                <div className="graduation-exam-requests__subheading">
                    <span>Exit-exam requests</span>
                    {!loading && !error && (
                        <span className="graduation-exam-requests__count">
                            {requests.length} {requests.length === 1 ? 'request' : 'requests'}
                            {counts.pending ? ` · ${counts.pending} pending` : ''}
                        </span>
                    )}
                </div>
            )}
            {loading ? (
                <SkeletonRows count={2} variant="card" label="Loading exit-exam requests" />
            ) : error ? (
                <>
                    <div className="graduation-exam-requests__notice" role="alert">
                        <AlertCircle size={18} aria-hidden="true" />
                        <span>{error}</span>
                        <Button type="button" size="sm" variant="outline" onClick={() => setRetry((value) => value + 1)}>
                            <RefreshCw size={14} aria-hidden="true" /> Retry
                        </Button>
                    </div>
                    {unmatchedAssignments.length > 0 && (
                        <div className="graduation-exam-requests__list">
                            {unmatchedAssignments.map((assignment, index) => (
                                <div key={String(assignment.exitExamRequestId?._id || assignment.exitExamRequestId || assignment.courseId?._id || index)} className="graduation-exam-requests__unmatched">
                                    <span className="graduation-exam-requests__course">
                                        <strong>{assignment.courseId?.name || 'Course title unavailable'}</strong>
                                        <small>{assignment.courseId?.courseCode || 'Course code unavailable'} · {assignment.courseId?.creditHours ?? '—'} Cr · Included in accepted plan</small>
                                    </span>
                                    <Badge variant="outline" className="graduation-exam-requests__state">Approved arrangement</Badge>
                                </div>
                            ))}
                            <p className="graduation-exam-requests__disclaimer">An approved exit-exam arrangement does not mean the exam was passed or its credits earned.</p>
                        </div>
                    )}
                </>
            ) : !hasRequestHistory ? (
                <div className="graduation-exam-requests__empty">
                    <FileCheck2 size={20} aria-hidden="true" />
                    <div>
                        <h3>Exit-exam requests</h3>
                        <p>No exit-exam requests have been submitted for you.</p>
                    </div>
                </div>
            ) : (
                <div className="graduation-exam-requests__list">
                    {requests.map((request, index) => {
                        const code = request.course?.courseCode || 'Course code unavailable';
                        const title = request.course?.name || 'Course title unavailable';
                        const status = STATUS_LABELS[request.status] || 'Status unavailable';
                        const submitted = readableDate(request.submittedAt);
                        const responded = readableDate(request.respondedAt);
                        const included = exitExamAssignments.some((assignment) =>
                            String(assignment.exitExamRequestId?._id || assignment.exitExamRequestId || '') === String(request._id)
                        );
                        return (
                            <details key={String(request._id || `${code}-${index}`)} className="graduation-exam-requests__item">
                                <summary>
                                    <span className="graduation-exam-requests__course">
                                        <strong>{title}</strong>
                                        <small>{code}{request.course?.creditHours != null ? ` · ${request.course.creditHours} Cr` : ''}{included ? ' · Included in accepted plan' : ''}</small>
                                    </span>
                                    <Badge variant="outline" className="graduation-exam-requests__state" data-status={request.status} data-request-status={request.status}>{status}</Badge>
                                    <ChevronDown size={16} className="graduation-exam-requests__chevron" aria-hidden="true" />
                                </summary>
                                <div className="graduation-exam-requests__details">
                                    <div>
                                        <span>Advisor's request</span>
                                        <p>{request.reason || 'No reason provided.'}</p>
                                        <small>{request.requestedByAdvisor?.fullName || 'Advisor'}{submitted ? ` · Submitted ${submitted}` : ''}</small>
                                    </div>
                                    <div>
                                        <span>Coordinator's response</span>
                                        {request.status === 'PENDING' ? (
                                            <p>Awaiting Coordinator review.</p>
                                        ) : (
                                            <>
                                                <p>{request.responseNote || 'No response note provided.'}</p>
                                                <small>{request.respondedByUser?.fullName || 'Coordinator'}{responded ? ` · Responded ${responded}` : ''}</small>
                                            </>
                                        )}
                                    </div>
                                </div>
                            </details>
                        );
                    })}
                    {unmatchedAssignments.map((assignment, index) => (
                        <div key={String(assignment.exitExamRequestId?._id || assignment.exitExamRequestId || assignment.courseId?._id || index)} className="graduation-exam-requests__unmatched">
                            <span className="graduation-exam-requests__course">
                                <strong>{assignment.courseId?.name || 'Course title unavailable'}</strong>
                                <small>{assignment.courseId?.courseCode || 'Course code unavailable'} · {assignment.courseId?.creditHours ?? '—'} Cr · Included in accepted plan</small>
                            </span>
                            <Badge variant="outline" className="graduation-exam-requests__state">Approved arrangement</Badge>
                        </div>
                    ))}
                    {exitExamAssignments.length > 0 && (
                        <p className="graduation-exam-requests__disclaimer">An approved exit-exam arrangement does not mean the exam was passed or its credits earned.</p>
                    )}
                </div>
            )}
        </section>
    );
}
