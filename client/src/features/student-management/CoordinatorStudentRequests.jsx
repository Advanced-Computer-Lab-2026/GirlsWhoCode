import { useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import DirectoryTabs from '@/components/advising/DirectoryTabs.jsx';
import PaginatedTable from '@/components/advising/PaginatedTable.jsx';
import TableEmptyState from '@/components/shared/TableEmptyState';
import { Button } from '@/components/ui/button.jsx';
import { requestDestination } from './coordinatorNavigation.js';
import CoordinatorDecisionForm from './CoordinatorDecisionForm.jsx';
import { decideExitExamRequest } from '../../api/exitExam.js';
import { decideMandatoryCourseRemovalRequest } from '../../api/mandatoryCourseRemovals.js';
import { notifyStudentWorkflowUpdated } from '../../api/studentWorkflowUpdates.js';
import { DirectoryResultsSkeleton } from '../advising-directory/DirectorySkeletons.jsx';
import { displayStatus, displayUpdatedAt } from '../advising-directory/presentation.js';
import { StaffSlotChangeRequestDetails } from '../slot-change-requests/StaffSlotChangeRequestDetails.jsx';

const requestTypes = {
    mandatory_course_removal: 'Mandatory-course removals',
    extra_hours: 'Extra hours',
    exit_exam: 'Exit exams',
    slot_change: 'Slot changes',
    group_swap: 'Schedule swaps',
};

const requestLabels = {
    mandatory_course_removal: 'Mandatory-course removal',
    extra_hours: 'Extra hours',
    exit_exam: 'Exit exam',
    slot_change: 'Slot change',
    group_swap: 'Schedule swap',
};

function requestSubject(request) {
    if (request.requestedHours != null) return `${request.requestedHours} hours`;
    return [request.courseCode, request.courseName].filter(Boolean).join(' · ') || '—';
}

function requestStatus(request) {
    if (request.requestType === 'extra_hours' && request.status === 'APPROVED' && request.settlementStatus && request.settlementStatus !== 'NOT_STARTED') {
        return displayStatus(request.settlementStatus);
    }
    return <span data-request-status={request.status} className="inline-flex rounded-full px-2.5 py-1 text-xs font-semibold">{displayStatus(request.status)}</span>;
}

function RequestDetails({ request, studentId, toSchedule, returnState, onClose, onChanged }) {
    if (request.requestType === 'slot_change') {
        return <StaffSlotChangeRequestDetails requestId={request.id} onClose={onClose} onChanged={onChanged} embedded />;
    }
    const destination = requestDestination(request, studentId);
    const canDecide = request.isPending && ['exit_exam', 'mandatory_course_removal'].includes(request.requestType);
    const decide = request.requestType === 'exit_exam' ? decideExitExamRequest : decideMandatoryCourseRemovalRequest;
    const openWorkflow = ['extra_hours', 'group_swap'].includes(request.requestType);

    return <section className="student-overview-card student-request-detail" aria-label="Selected request">
        <div className="student-request-detail-heading">
            <h3>{requestLabels[request.requestType]}</h3>
            <Button variant="ghost" size="sm" onClick={onClose}>Close</Button>
        </div>
        <dl className="student-overview-fields">
            <div><dt>Course or hours</dt><dd>{requestSubject(request)}</dd></div>
            <div><dt>Status</dt><dd role="status">{requestStatus(request)}</dd></div>
            <div><dt>Submitted (Cairo time)</dt><dd>{displayUpdatedAt(request.submittedAt)}</dd></div>
            {request.reason && <div><dt>Reason</dt><dd>{request.reason}</dd></div>}
            {request.responseNote && <div><dt>Response note</dt><dd>{request.responseNote}</dd></div>}
            {request.paymentChoice && <div><dt>Payment choice</dt><dd>{displayStatus(request.paymentChoice)}</dd></div>}
            {request.paymentChoice && request.settlementStatus && (
                <div><dt>Settlement</dt><dd>{displayStatus(request.settlementStatus)}</dd></div>
            )}
        </dl>
        {canDecide && <>
            {request.requestType === 'mandatory_course_removal' && <p>
                Approving removes the course from the mandatory list. Rejecting keeps it mandatory.
            </p>}
            <CoordinatorDecisionForm onDecide={async (decision, responseNote) => {
                await decide(request.id, { decision, responseNote });
                onChanged();
            }} />
        </>}
        {openWorkflow && destination && <Button variant="outline" nativeButton={false}
            render={<Link to={request.requestType === 'group_swap' ? toSchedule : destination.to} state={returnState} />}>
            {destination.label}
        </Button>}
    </section>;
}

export default function CoordinatorStudentRequests() {
    const { student, requests, retryRequests, toTab, returnState } = useOutletContext();
    const [type, setType] = useState('all');
    const [selectedId, setSelectedId] = useState(null);
    const rows = requests.value ?? [];
    const filtered = type === 'all' ? rows : rows.filter(request => request.requestType === type);
    const selected = filtered.find(request => request.id === selectedId);
    const tabs = [
        { id: 'all', label: 'All requests', count: rows.length },
        ...Object.entries(requestTypes).map(([id, label]) => ({
            id, label, count: rows.filter(request => request.requestType === id).length,
        })),
    ];
    const columns = [
        { key: 'requestType', label: 'Request', render: request => requestLabels[request.requestType] },
        { key: 'subject', label: 'Course or hours', render: requestSubject },
        { key: 'status', label: 'Status', render: requestStatus },
        { key: 'submittedAt', label: 'Submitted (Cairo time)', render: request => displayUpdatedAt(request.submittedAt) },
    ];

    return <section className="student-requests" aria-label="Student requests">
        <header className="student-workspace-heading"><h2>Requests</h2></header>
        {requests.status === 'loading' && <DirectoryResultsSkeleton columns={columns.map(column => column.label)} loadingLabel="Loading student requests" />}
        {requests.status === 'error' && <div className="coordinator-feedback" role="alert">
            <p>Student requests could not be loaded.</p>
            <Button variant="outline" onClick={retryRequests}>Retry requests</Button>
        </div>}
        {requests.status === 'success' && <>
            <DirectoryTabs variant="workspace" views={tabs} selectedId={type} label="Request types" onSelect={next => {
                setType(next);
                setSelectedId(null);
            }} />
            <div className={selected ? 'student-requests-grid student-requests-grid--selected' : 'student-requests-grid'}>
                {filtered.length ? <PaginatedTable key={type} rows={filtered} columns={columns} itemLabel="requests"
                    className="academic-records-table"
                    scrollLabel="Student requests. Scroll horizontally to see all columns."
                    onRowClick={request => setSelectedId(request.id)}
                    getRowLabel={request => `Open ${requestLabels[request.requestType]}`}
                    getRowClassName={request => request.id === selectedId ? 'student-request-selected' : ''}
                /> : <TableEmptyState title="No requests" description="There are no requests of this type for this student." />}
                {selected && <aside className="student-requests-side">
                    <RequestDetails key={selected.id} request={selected} studentId={student.id}
                        toSchedule={toTab('schedule')} returnState={returnState}
                        onClose={() => setSelectedId(null)} onChanged={notifyStudentWorkflowUpdated} />
                </aside>}
            </div>
        </>}
    </section>;
}
