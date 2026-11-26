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
import MatchedTableSkeleton from '../../components/shared/MatchedTableSkeleton.jsx';
import { countWithNoun, displayStatus, displayUpdatedAt } from '../advising-directory/presentation.js';
import { StaffSlotChangeRequestDetails } from '../slot-change-requests/StaffSlotChangeRequestDetails.jsx';

import { WorkspaceStatus } from './advisingWorkspacePresentation.jsx';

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

function requestSubject(request, refined) {
    if (request.requestedHours != null) return refined ? countWithNoun(request.requestedHours, 'hour') : `${request.requestedHours} hours`;
    return [request.courseCode, request.courseName].filter(Boolean).join(' · ') || '—';
}

function requestStatus(request) {
    if (request.requestType === 'extra_hours' && request.status === 'APPROVED' && request.settlementStatus && request.settlementStatus !== 'NOT_STARTED') {
        return request.settlementStatus;
    }
    return request.status;
}

function RequestDetails({ refined, request, studentId, toSchedule, returnState, onClose, onChanged }) {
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
            <div><dt>Course or hours</dt><dd>{requestSubject(request, refined)}</dd></div>
            <div><dt>Status</dt><dd role="status">{refined ? <WorkspaceStatus value={requestStatus(request)} /> : displayStatus(requestStatus(request))}</dd></div>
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
    const { student, coordinatorAdvising: refined, coordinatorNormal, requests, retryRequests, toTab, returnState } = useOutletContext();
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
        { key: 'subject', label: 'Course or hours', render: request => requestSubject(request, refined) },
        { key: 'status', label: 'Status', render: request => refined ? <WorkspaceStatus value={requestStatus(request)} /> : displayStatus(requestStatus(request)) },
        { key: 'submittedAt', label: 'Submitted (Cairo time)', render: request => displayUpdatedAt(request.submittedAt) },
    ];

    const categories = <DirectoryTabs variant="workspace" views={tabs} selectedId={type} label="Request types" onSelect={next => {
        setType(next);
        setSelectedId(null);
    }} />;

    return <section className="student-requests" aria-label="Student requests">
        <header className="student-workspace-heading"><h2>Requests</h2>
            {refined && requests.status === 'success' && categories}
            {refined && requests.status === 'loading' && <div className="coordinator-advising-tab-skeleton" aria-hidden="true">
                {Object.keys(requestTypes).concat('all').map(key => <span key={key} className="acl-skeleton-line" />)}
            </div>}
        </header>
        {requests.status === 'loading' && <MatchedTableSkeleton columns={columns} tableClassName="academic-records-table" loadingLabel="Loading student requests" />}
        {requests.status === 'error' && <div className="coordinator-feedback" role="alert">
            <p>Student requests could not be loaded.</p>
            <Button variant="outline" onClick={retryRequests}>Retry requests</Button>
        </div>}
        {requests.status === 'success' && <>
            {!refined && categories}
            <div className={selected ? 'student-requests-grid student-requests-grid--selected' : 'student-requests-grid'}>
                {filtered.length ? <PaginatedTable integrated={refined || coordinatorNormal} key={type} rows={filtered} columns={columns} itemLabel={refined && filtered.length === 1 ? "request" : "requests"}
                    className="academic-records-table"
                    scrollLabel="Student requests. Scroll horizontally to see all columns."
                    onRowClick={request => setSelectedId(request.id)}
                    getRowLabel={request => `Open ${requestLabels[request.requestType]}`}
                    getRowClassName={request => request.id === selectedId ? 'student-request-selected' : ''}
                /> : <TableEmptyState title={refined && type !== 'all' ? `No ${requestLabels[type].toLowerCase()} requests` : "No requests"} description={refined ? "This student has no requests of this type." : "There are no requests of this type for this student."} />}
                {selected && <aside className="student-requests-side">
                    <RequestDetails refined={refined} key={selected.id} request={selected} studentId={student.id}
                        toSchedule={toTab('schedule')} returnState={returnState}
                        onClose={() => setSelectedId(null)} onChanged={notifyStudentWorkflowUpdated} />
                </aside>}
            </div>
        </>}
    </section>;
}
