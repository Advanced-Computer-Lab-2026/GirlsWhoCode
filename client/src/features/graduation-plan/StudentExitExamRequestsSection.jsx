import { useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, History, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import ContextNotePopover from '@/components/shared/ContextNotePopover.jsx';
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

    const showPlan = plan?.status === 'ACCEPTED';
    const approved = exitExamAssignments;
    // Keep the latest actual request per course visible, including rejected decisions.
    // Match accepted arrangements by request ID, never infer a response from an arrangement.
    const latestByCourse = new Map();
    const requestTime = request => Date.parse(request.submittedAt || request.createdAt || '') || 0;
    for (const request of requests) {
        const key = String(request.course?._id || request.course?.courseCode || request._id);
        const previous = latestByCourse.get(key);
        if (!previous || requestTime(request) > requestTime(previous)) latestByCourse.set(key, request);
    }
    const arrangementRequestId = assignment => String(assignment.exitExamRequestId?._id || assignment.exitExamRequestId || '');
    const latest = [...latestByCourse.values()].filter(request => !approved.some(assignment => arrangementRequestId(assignment) === String(request._id)));
    const response = request => request && request.status !== 'PENDING' ? <ContextNotePopover compact title="Coordinator response" label={`View Coordinator response for ${request.course?.courseCode || 'exit exam'}`} triggerText="Response" panelClassName="student-plan-note" content={<div className="student-plan-history-list"><article><strong>{STATUS_LABELS[request.status] || 'Status unavailable'}</strong><p>{request.responseNote || 'No response note provided.'}</p><p>{request.respondedByUser?.fullName || 'Coordinator'}{readableDate(request.respondedAt) ? ` · ${readableDate(request.respondedAt)}` : ''}</p></article></div>} /> : null;
    const historyContent = loading ? <SkeletonRows count={2} label="Loading exit-exam requests" /> : error ? <p>{error}</p> : requests.length === 0 ? <p>No separate exit-exam requests have been submitted for you.</p> : (
        <div className="student-plan-history-list">
            {requests.map((request, index) => (
                <article key={String(request._id || index)}>
                    <strong>{request.course?.name || 'Course title unavailable'}</strong>
                    <p>{request.course?.courseCode || 'Course code unavailable'}{request.course?.creditHours != null ? ` · ${request.course.creditHours} Cr` : ''} · {STATUS_LABELS[request.status] || 'Status unavailable'}</p>
                    <p>Advisor: {request.requestedByAdvisor?.fullName || 'Advisor'}{readableDate(request.submittedAt) ? ` · ${readableDate(request.submittedAt)}` : ''}</p>
                    <p>{request.reason || 'No reason provided.'}</p>
                    <p>Coordinator: {request.status === 'PENDING' ? 'Awaiting review' : request.respondedByUser?.fullName || 'Coordinator'}{readableDate(request.respondedAt) ? ` · ${readableDate(request.respondedAt)}` : ''}</p>
                    {request.status !== 'PENDING' && <p>{request.responseNote || 'No response note provided.'}</p>}
                    {approved.some(a => String(a.exitExamRequestId?._id || a.exitExamRequestId || '') === String(request._id)) && <p>Included in accepted plan.</p>}
                </article>
            ))}
        </div>
    );
    return (
        <section id="exit-exam-requests" className="graduation-exam-requests student-plan-decisions" role="region" aria-label="Plan decisions and exit exams">
            {showPlan && <div className="student-plan-decision-row student-plan-approval-summary">
                <CheckCircle2 size={22} aria-hidden="true" />
                <div className="student-plan-decision-copy"><h2>Plan accepted</h2><p>Your graduation plan has been approved.</p></div>
                <ContextNotePopover compact title="Approval details" label="View approval details" triggerText="Details" panelClassName="student-plan-note" content={<div className="student-plan-history-list"><article><strong>Prepared by advisor</strong><p>{plan.createdByAdvisorId?.fullName || student?.assignedAdvisor?.fullName || 'Academic Advisor'}</p>{plan.submittedAt && <p>Submitted {readableDate(plan.submittedAt) || 'Date unavailable'}</p>}</article><article><strong>Accepted by coordinator</strong><p>{plan.respondedByUserId?.fullName || 'Advising Coordinator'}</p>{plan.respondedAt && <p>Accepted {readableDate(plan.respondedAt) || 'Date unavailable'}</p>}{plan.responseNote && <p>{plan.responseNote}</p>}</article></div>} />
            </div>}
            <div className="student-plan-decision-row student-plan-exam-heading">
                <h3>Exit exams</h3>
                <ContextNotePopover compact title="Exit-exam request history" label="View exit-exam request history" triggerText="History" triggerIcon={History} panelClassName="student-plan-note" content={historyContent} />
            </div>
            {approved.map((assignment, index) => (
                <div key={String(assignment._id || assignment.exitExamRequestId?._id || assignment.exitExamRequestId || assignment.courseId?._id || index)} className="student-plan-decision-row student-plan-exam-row">
                    <span className="student-plan-decision-copy"><strong>{assignment.courseId?.name || 'Course title unavailable'}</strong><small>{assignment.courseId?.courseCode || 'Course code unavailable'} · {assignment.courseId?.creditHours ?? '—'} credits</small></span>
                    <span className="student-plan-exam-status">Approved arrangement</span>
                    {response(requests.find(request => String(request._id) === arrangementRequestId(assignment)))}
                    <ContextNotePopover compact title="Approved arrangement" label="About approved exit-exam arrangement" panelClassName="student-plan-note" content="Included in your accepted plan. Approval does not mean the exam was passed or its credits earned." />
                </div>
            ))}
            {latest.map((request, index) => <div key={String(request._id || index)} className="student-plan-decision-row student-plan-exam-row"><span className="student-plan-decision-copy"><strong>{request.course?.name || 'Course title unavailable'}</strong><small>{request.course?.courseCode || 'Course code unavailable'}</small></span><Badge variant="outline" data-status={request.status}>{STATUS_LABELS[request.status] || 'Status unavailable'}</Badge>{response(request)}</div>)}
            {loading ? <SkeletonRows count={1} label="Loading exit-exam requests" /> : error ? <div className="graduation-exam-requests__notice" role="alert"><AlertCircle size={18} aria-hidden="true" /><span>{error}</span><Button type="button" size="sm" variant="outline" onClick={() => setRetry(value => value + 1)}><RefreshCw size={14} aria-hidden="true" /> Retry</Button></div> : !approved.length && !latest.length ? <p className="student-plan-exam-empty">{requests.length ? 'No current exit-exam arrangements or pending requests.' : 'No exit-exam arrangements or requests.'}</p> : null}
        </section>
    );
}
