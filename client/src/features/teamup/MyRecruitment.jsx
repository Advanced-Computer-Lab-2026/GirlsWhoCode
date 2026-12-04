import { useState } from 'react';
import { Check, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '../../components/ui/button.jsx';
import { ActionDialog } from '../../components/shared/ActionDialog.jsx';
import { Panel, State } from './shared.jsx';
import { errorMessage, formatDate, teamUp, useTeamUp } from './resources.js';

const labels = { PENDING: 'Pending', ACCEPTED: 'Accepted', REJECTED: 'Rejected', WITHDRAWN: 'Withdrawn', DECLINED: 'Declined' };

export function MyRecruitment({ onDecision }) {
    const [refresh, setRefresh] = useState(0);
    const applications = useTeamUp('/applications/me', refresh);
    const invitations = useTeamUp('/invitations/me', refresh);
    const [selection, setSelection] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const withdrawing = selection?.decision === 'WITHDRAWN';
    const accepting = selection?.decision === 'ACCEPTED';
    const reload = () => setRefresh(value => value + 1);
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
            onDecision();
        } catch (err) { setError(errorMessage(err)); }
        finally { setBusy(false); }
    }
    function section(title, result, isInvitation) {
        return <Panel>
            <div className="teamup-section-head"><h2>{title}</h2>
                {result.data && <span>{result.data.filter(item => item.status === 'PENDING').length} pending</span>}</div>
            {!result.data ? <State result={result} retry={reload} label={`Loading ${title.toLowerCase()}`} />
                : !result.data.length ? <p>{isInvitation ? 'No invitations received yet.' : 'No applications submitted yet.'}</p>
                    : <div className="teamup-role-list">{result.data.map(record => <article key={record.id} className="teamup-review-role">
                        <div className="teamup-section-head"><strong>{record.projectTitle}</strong><span>{labels[record.status]}</span></div>
                        <p>{record.roleTitle} · {formatDate(record.createdAt)}</p>
                        {record.message && <p className="teamup-description whitespace-pre-wrap break-words">{record.message}</p>}
                        {record.status !== 'PENDING' && <p>{record.status === 'WITHDRAWN' ? 'Withdrawn' : 'Decision recorded'} {formatDate(record.updatedAt)}</p>}
                        {!isInvitation && record.status === 'PENDING' && <div className="teamup-actions">
                            <Button variant="outline" disabled={busy} onClick={() => choose(record, 'WITHDRAWN')}>Withdraw application</Button>
                        </div>}
                        {isInvitation && record.status === 'PENDING' && <div className="teamup-actions">
                            <Button disabled={busy} onClick={() => choose(record, 'ACCEPTED')}><Check size={16} /> Accept</Button>
                            <Button variant="outline" disabled={busy} onClick={() => choose(record, 'DECLINED')}><X size={16} /> Decline</Button>
                        </div>}
                    </article>)}</div>}
        </Panel>;
    }
    return <>
        {section('Received invitations', invitations, true)}
        {section('My applications', applications, false)}
        {selection && <ActionDialog open onClose={() => !busy && setSelection(null)} busy={busy} icon={accepting ? Check : X}
            title={withdrawing ? 'Withdraw application?' : accepting ? 'Accept invitation?' : 'Decline invitation?'}
            description={withdrawing ? 'Your application will be withdrawn and its history retained.' : accepting ? 'You will join this team if all recruitment checks pass.' : 'This invitation will be declined and its history retained.'}
            footer={<><Button variant="outline" className="action-dialog-cancel" disabled={busy} onClick={() => setSelection(null)}>Cancel</Button>
                <Button className="action-dialog-submit" disabled={busy} onClick={submit}>{busy ? 'Saving…' : withdrawing ? 'Withdraw application' : accepting ? 'Accept invitation' : 'Decline invitation'}</Button></>}>
            <div className="action-dialog-context"><h3>{selection.record.projectTitle}</h3><p>{selection.record.roleTitle}</p></div>
            {error && <p role="alert" className="action-dialog-field-error">{error}</p>}
        </ActionDialog>}
    </>;
}
