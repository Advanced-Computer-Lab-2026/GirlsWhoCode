import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { UserMinus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '../../components/ui/button.jsx';
import { ActionDialog } from '../../components/shared/ActionDialog.jsx';
import { LinkButton, State } from './shared.jsx';
import { base, errorMessage, teamUp, useTeamUp } from './resources.js';

export function TeamMembers({ project, onChanged }) {
    const navigate = useNavigate();
    const { state } = useLocation();
    const [refresh, setRefresh] = useState(0);
    const result = useTeamUp(`/teams/${project.id}/members`, refresh);
    const [selection, setSelection] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    async function submit() {
        if (!selection || busy) return;
        setBusy(true);
        setError('');
        try {
            await teamUp(`/teams/${project.id}/members/${selection.id}/end`, { method: 'post' });
            toast.success(selection.isMe ? 'You left the team.' : 'Member removed.');
            if (selection.isMe) navigate(`${base}/my-teams`);
            else {
                setSelection(null);
                setRefresh(value => value + 1);
                onChanged();
            }
        } catch (err) { setError(errorMessage(err)); }
        finally { setBusy(false); }
    }
    return <section>
        <div className="teamup-section-head"><h3>Team members</h3><span>{project.maxTeamSize - project.remaining} of {project.maxTeamSize} seats filled</span></div>
        {!result.data ? <State result={result} retry={() => setRefresh(value => value + 1)} label="Loading team members" /> :
            <div className="teamup-member-list">{result.data.map(member => <article key={member.id} className="teamup-member-row">
                <div><strong>{member.name}{member.isMe ? ' (you)' : ''}</strong><p>{member.roleTitle}{member.isOwner ? " · Owner" : ""}</p></div>
                {!member.isOwner && (project.isOwner || member.isMe) && <div className="teamup-actions">
                    <Button variant="outline" disabled={busy} onClick={() => { setError(''); setSelection(member); }}>
                        <UserMinus size={16} />{member.isMe ? 'Leave team' : 'Remove member'}</Button>
                </div>}
            </article>)}</div>}
        {project.isOwner && <div className="teamup-actions"><LinkButton to={`${base}/projects/${project.id}/edit`} state={state}>Manage roles</LinkButton></div>}
        {selection && <ActionDialog open onClose={() => !busy && setSelection(null)} busy={busy} icon={UserMinus}
            title={selection.isMe ? 'Leave team?' : 'Remove member?'}
            description="Team access will end and the position will become available if recruitment is open. Membership history is retained."
            footer={<><Button variant="outline" className="action-dialog-cancel" disabled={busy} onClick={() => setSelection(null)}>Cancel</Button>
                <Button className="action-dialog-submit" disabled={busy} onClick={submit}>{busy ? 'Saving…' : selection.isMe ? 'Leave team' : 'Remove member'}</Button></>}>
            <div className="action-dialog-context"><h3>{selection.name}</h3><p>{project.title} · {selection.roleTitle}</p></div>
            {error && <p role="alert" className="action-dialog-field-error">{error}</p>}
        </ActionDialog>}
    </section>;
}
