import { useState } from 'react';
import { Check, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '../../components/ui/button.jsx';
import { ActionDialog } from '../../components/shared/ActionDialog.jsx';
import { State } from './shared.jsx';
import { errorMessage, formatDate, teamUp } from './resources.js';

const labels = { PENDING: 'Pending', ACCEPTED: 'Accepted', REJECTED: 'Rejected', WITHDRAWN: 'Withdrawn', DECLINED: 'Declined', SUPERSEDED: 'Already joined' };

export function MyRecruitment({ section, result, onDecision }) {
    const isInvitation = section === 'invitations';
    const title = isInvitation ? 'Received invitations' : 'My applications';
    const [selection, setSelection] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const withdrawing = selection?.decision === 'WITHDRAWN';
    const accepting = selection?.decision === 'ACCEPTED';
    const reload = onDecision;
    function choose(record, decision) {
        setError('');
        setSelection({ record, decision });
    }
    async function submit() {
        if (!selection || busy) return;
        setBusy(true);
        setError('');
        try {
            if (withdrawing) {
                await teamUp(`/applications/${selection.record.id}/withdraw`, { method: 'post' });
            } else await teamUp(`/invitations/${selection.record.id}/decision`, {
                method: 'post', data: { decision: selection.decision },
            });
            toast.success(withdrawing ? 'Application withdrawn.' : accepting ? 'Invitation accepted.' : 'Invitation declined.');
            setSelection(null);
            reload();
        } catch (err) { setError(errorMessage(err)); }
        finally { setBusy(false); }
    }
    const records = result.data ? [...result.data].sort((a, b) =>
        Number(b.status === 'PENDING') - Number(a.status === 'PENDING') || new Date(b.createdAt) - new Date(a.createdAt)) : [];
    return <>
        <div className="teamup-request-heading"><h3>{title}</h3><p>{isInvitation ? 'Respond to invitations from project owners.' : 'Track the status of roles you applied for.'}</p></div>
        {!result.data ? <State result={result} retry={reload} label={`Loading ${title.toLowerCase()}`} skeleton="requests" />
            : !records.length ? <p className="teamup-request-empty">{isInvitation ? 'No invitations received yet.' : 'No applications submitted yet.'}</p>
            : <div className="teamup-request-scroll"><table className="teamup-request-table">
                <thead><tr><th scope="col">Project / role</th><th scope="col">{isInvitation ? 'Received' : 'Applied'}</th><th scope="col">Status</th><th scope="col">Actions</th></tr></thead>
                <tbody>{records.map(record => <tr key={record.id}>
                    <td><strong>{record.projectTitle}</strong><p>{record.roleTitle}</p>
                        {(record.message || record.status !== 'PENDING') && <details><summary>View details</summary>
                            {record.message && <p className="teamup-description whitespace-pre-wrap break-words">{record.message}</p>}
                            {record.status === 'SUPERSEDED' && <p>Automatically resolved because you joined this project.</p>}
                            {record.status !== 'PENDING' && <p>{record.status === 'WITHDRAWN' ? 'Withdrawn' : 'Decision recorded'} {formatDate(record.updatedAt)}</p>}
                        </details>}</td>
                    <td>{formatDate(record.createdAt)}</td>
                    <td><span className="teamup-status teamup-request-status" data-status={record.status}>{labels[record.status] || record.status}</span></td>
                    <td><div className="teamup-request-actions">
                        {record.status === 'PENDING' ? isInvitation ? <>
                            <Button disabled={busy} onClick={() => choose(record, 'ACCEPTED')}><Check size={16} /> Accept</Button>
                            <Button variant="outline" disabled={busy} onClick={() => choose(record, 'DECLINED')}><X size={16} /> Decline</Button>
                        </> : <Button variant="outline" disabled={busy} onClick={() => choose(record, 'WITHDRAWN')}>Withdraw application</Button> : <span aria-label="No available actions">—</span>}
                    </div></td>
                </tr>)}</tbody>
            </table></div>}
        {selection && <ActionDialog className="village-action-dialog" open onClose={() => !busy && setSelection(null)} busy={busy} icon={accepting ? Check : X}
            title={withdrawing ? 'Withdraw application?' : accepting ? 'Accept invitation?' : 'Decline invitation?'}
            description={withdrawing ? 'Your application will be withdrawn and its history retained.' : accepting ? 'You will join this team if all recruitment checks pass.' : 'This invitation will be declined and its history retained.'}
            footer={<><Button variant="outline" className="action-dialog-cancel" disabled={busy} onClick={() => setSelection(null)}>Cancel</Button>
                <Button className="action-dialog-submit" disabled={busy} onClick={submit}>{busy ? 'Saving…' : withdrawing ? 'Withdraw application' : accepting ? 'Accept invitation' : 'Decline invitation'}</Button></>}>
            <div className="action-dialog-context"><h3>{selection.record.projectTitle}</h3><p>{selection.record.roleTitle}</p></div>
            {error && <p role="alert" className="action-dialog-field-error">{error}</p>}
        </ActionDialog>}
    </>;
}
