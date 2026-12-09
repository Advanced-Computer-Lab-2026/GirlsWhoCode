import { useId, useState } from 'react';
import { Send } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '../../components/ui/button.jsx';
import { Textarea } from '../../components/ui/textarea.jsx';
import { ActionDialog } from '../../components/shared/ActionDialog.jsx';
import { base, errorMessage, teamUp, useTeamUp } from './resources.js';
import { LinkButton } from './shared.jsx';

export function ApplyForRole({ project, role, onApplied }) {
    const formId = useId();
    const [open, setOpen] = useState(false);
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);
    const [submitted, setSubmitted] = useState(false);
    const profile = useTeamUp(open ? '/profile/me' : null);

    async function submit(event) {
        event.preventDefault();
        if (saving || !message.trim() || !profile.data) return;
        setSaving(true);
        setError('');
        try {
            await teamUp(`/projects/${project.id}/applications`, { method: 'post', data: { roleId: role.id, message: message.trim() } });
            setSubmitted(true);
            setOpen(false);
            toast.success('Application submitted.');
            onApplied();
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setSaving(false);
        }
    }

    if (submitted) return <p role="status">Application pending</p>;
    function close() {
        if (saving) return;
        setOpen(false);
        setError('');
    }

    return <>
        <Button onClick={() => { setError(''); setOpen(true); }}>Apply for role</Button>
        <ActionDialog className="village-action-dialog" open={open} onClose={close} busy={saving} icon={Send}
            title={`Apply for ${role.title}`}
            description="Tell the project owner about your relevant experience."
            footer={<>
                <Button type="button" variant="outline" className="action-dialog-cancel" disabled={saving} onClick={close}>Cancel</Button>
                <Button type="submit" form={formId} className="action-dialog-submit" disabled={saving || !profile.data || !message.trim()}>{saving ? 'Submitting…' : 'Submit application'}</Button>
            </>}>
            <form id={formId} onSubmit={submit}>
                <div className="action-dialog-context">
                    <h3>{project.title}</h3>
                    <p>{role.title} · Applying does not reserve a seat.</p>
                </div>
                {profile.loading && <p role="status" className="action-dialog-helper">Checking collaboration profile…</p>}
                {profile.error && <p role="alert" className="action-dialog-field-error">{profile.error}</p>}
                {profile.data === null && <div className="grid gap-2"><p>Create your collaboration profile before applying.</p>
                    <LinkButton to={`${base}/profile`}>Create collaboration profile</LinkButton></div>}
                {profile.data && <div className="action-dialog-field">
                    <label htmlFor={`${formId}-message`}>Relevant experience <span className="action-dialog-required">*</span></label>
                    <Textarea id={`${formId}-message`} value={message} onChange={event => setMessage(event.target.value)} rows={5} maxLength={4000}
                        required disabled={saving} placeholder="Describe your experience and why you are interested in this role." />
                    <span className="action-dialog-helper text-right">{message.length}/4000 characters</span>
                </div>}
                {error && <p role="alert" className="action-dialog-field-error">{error}</p>}
            </form>
        </ActionDialog>
    </>;
}
