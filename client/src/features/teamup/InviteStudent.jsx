import { useId, useState } from 'react';
import { UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '../../components/ui/button.jsx';
import { Textarea } from '../../components/ui/textarea.jsx';
import { ActionDialog } from '../../components/shared/ActionDialog.jsx';
import { errorMessage, teamUp } from './resources.js';

export function InviteStudent({ project, role, candidate, onInvited }) {
    const formId = useId();
    const [open, setOpen] = useState(false);
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);
    const [submitted, setSubmitted] = useState(false);
    function close() {
        if (!saving) { setOpen(false); setError(''); }
    }
    async function submit(event) {
        event.preventDefault();
        if (saving || submitted || candidate.invitationPending) return;
        setSaving(true);
        setError('');
        try {
            await teamUp(`/projects/${project.id}/invitations`, { method: 'post', data: {
                studentId: candidate.id, roleId: role.id, message: message.trim(),
            } });
            setSubmitted(true);
            setOpen(false);
            toast.success('Invitation sent.');
            onInvited();
        } catch (err) { setError(errorMessage(err)); }
        finally { setSaving(false); }
    }
    if (submitted || candidate.invitationPending) return <p role="status">Invitation pending</p>;
    return <>
        <Button onClick={() => { setError(''); setOpen(true); }}><UserPlus size={16} /> Invite student</Button>
        <ActionDialog className="village-action-dialog" open={open} onClose={close} busy={saving} icon={UserPlus}
            title={`Invite ${candidate.name}`} description="Invite this student to join your project."
            footer={<>
                <Button type="button" variant="outline" className="action-dialog-cancel" disabled={saving} onClick={close}>Cancel</Button>
                <Button type="submit" form={formId} className="action-dialog-submit" disabled={saving}>{saving ? 'Sending…' : 'Send invitation'}</Button>
            </>}>
            <form id={formId} onSubmit={submit}>
                <div className="action-dialog-context"><h3>{project.title}</h3>
                    <p>{role.title} · An invitation does not reserve a seat.</p></div>
                <div className="action-dialog-field">
                    <label htmlFor={`${formId}-message`}>Invitation message (optional)</label>
                    <Textarea id={`${formId}-message`} value={message} onChange={event => setMessage(event.target.value)}
                        rows={4} maxLength={4000} disabled={saving} placeholder="Tell the student why you would like them to join." />
                    <span className="action-dialog-helper text-right">{message.length}/4000 characters</span>
                </div>
                {error && <p role="alert" className="action-dialog-field-error">{error}</p>}
            </form>
        </ActionDialog>
    </>;
}
