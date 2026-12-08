import { useState } from 'react';
import { Check, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '../../components/ui/button.jsx';
import { ActionDialog } from '../../components/shared/ActionDialog.jsx';
import { State } from './shared.jsx';
import { errorMessage, formatDate, teamUp, useTeamUp } from './resources.js';

const labels = { PENDING: 'Pending', ACCEPTED: 'Accepted', REJECTED: 'Rejected', WITHDRAWN: 'Withdrawn', SUPERSEDED: 'Already joined' };

export function ProjectApplications({ project, onDecision }) {
    const [refresh, setRefresh] = useState(0);
    const result = useTeamUp(`/projects/${project.id}/applications`, refresh);
    const [selection, setSelection] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const accepting = selection?.decision === 'ACCEPTED';
    function choose(application, decision) {
        setError('');
        setSelection({ application, decision });
    }
    async function submit() {
        if (busy || !selection) return;
        setBusy(true);
        setError('');
        try {
            await teamUp(`/projects/${project.id}/applications/${selection.application.id}/decision`, {
                method: 'post', data: { decision: selection.decision },
            });
            toast.success(accepting ? 'Application accepted.' : 'Application rejected.');
            setSelection(null);
            setRefresh(value => value + 1);
            onDecision();
        } catch (err) { setError(errorMessage(err)); }
        finally { setBusy(false); }
    }
    return <section>
        <div className="teamup-section-head"><h3>Project applications</h3>
            {result.data && <span>{result.data.filter(item => item.status === 'PENDING').length} pending</span>}</div>
        {!result.data ? <State result={result} retry={() => setRefresh(value => value + 1)} label="Loading applications" skeleton="applications" />
            : !result.data.length ? <p>No applications received yet.</p>
                : <div className="teamup-work-table teamup-applications-table"><table><thead><tr><th>Applicant</th><th>Role</th><th>Applied</th><th>Status</th><th>Actions</th></tr></thead><tbody>{result.data.map(application => {
                    const role = project.roles.find(item => item.id === application.roleId);
                    const canAccept = project.status === 'OPEN' && role?.remaining > 0;
                    return <tr key={application.id}>
                        <td><strong>{application.name}</strong><details><summary>View application</summary><p className="teamup-description whitespace-pre-wrap break-words">{application.message}</p></details></td>
                        <td>{application.roleTitle}</td><td>{formatDate(application.createdAt)}</td><td><span className="teamup-status" data-status={application.status === 'ACCEPTED' ? 'CONFIRMED' : application.status}>{labels[application.status]}</span></td>
                        <td>{application.status === 'PENDING' && <>{!canAccept && <p className="teamup-action-note">Role unavailable</p>}
                            <div className="teamup-actions"><Button size="sm" disabled={!canAccept || busy} onClick={() => choose(application, 'ACCEPTED')}><Check size={16} /> Accept</Button>
                                <Button size="sm" variant="outline" disabled={busy} onClick={() => choose(application, 'REJECTED')}><X size={16} /> Reject</Button></div></>}</td>
                    </tr>;
                })}</tbody></table></div>}
        {selection && <ActionDialog open onClose={() => !busy && setSelection(null)} busy={busy} icon={accepting ? Check : X}
            title={accepting ? 'Accept application?' : 'Reject application?'}
            description={accepting ? 'The student will join your team if all recruitment checks pass.' : 'This application will be rejected and its history retained.'}
            footer={<><Button variant="outline" className="action-dialog-cancel" disabled={busy} onClick={() => setSelection(null)}>Cancel</Button>
                <Button className="action-dialog-submit" disabled={busy} onClick={submit}>{busy ? 'Saving…' : accepting ? 'Accept application' : 'Reject application'}</Button></>}>
            <div className="action-dialog-context"><h3>{selection.application.name}</h3><p>{project.title} · {selection.application.roleTitle}</p></div>
            {error && <p role="alert" className="action-dialog-field-error">{error}</p>}
        </ActionDialog>}
    </section>;
}
