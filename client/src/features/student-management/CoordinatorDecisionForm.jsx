import { useId, useState } from 'react';
import { Button } from '@/components/ui/button.jsx';

export default function CoordinatorDecisionForm({
    onDecide,
    approveLabel = 'Approve request',
    rejectLabel = 'Reject request',
    approveValue = 'APPROVED',
}) {
    const noteId = useId();
    const [note, setNote] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    async function submit(event) {
        event.preventDefault();
        const decision = event.nativeEvent.submitter?.value;
        if (!decision || !note.trim() || busy) return;
        setBusy(true);
        setError('');
        try {
            await onDecide(decision, note.trim());
        } catch (err) {
            setError(err.response?.data?.error?.message ?? 'The decision could not be saved. Try again.');
        } finally {
            setBusy(false);
        }
    }

    return <form className="student-request-decision" onSubmit={submit} aria-busy={busy}>
        <label htmlFor={noteId}>Response note</label>
        <textarea id={noteId} value={note} onChange={event => setNote(event.target.value)}
            rows={3} maxLength={1000} required disabled={busy} />
        {error && <p role="alert">{error}</p>}
        <div className="student-overview-links">
            <Button type="submit" value="REJECTED" variant="outline" disabled={busy || !note.trim()}>{rejectLabel}</Button>
            <Button type="submit" value={approveValue} disabled={busy || !note.trim()}>{approveLabel}</Button>
        </div>
    </form>;
}
