import { useId, useState } from 'react';
import { AlertCircle } from 'lucide-react';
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
    const [noteError, setNoteError] = useState('');

    async function submit(event) {
        event.preventDefault();
        const decision = event.nativeEvent.submitter?.value;
        if (!decision || busy) return;
        if (!note.trim()) {
            setNoteError('Please fill in this note to proceed.');
            return;
        }
        setNoteError('');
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

    return <form className="student-request-decision" onSubmit={submit} aria-busy={busy} noValidate>
        <label htmlFor={noteId} className="flex items-center gap-1 text-xs font-bold text-slate-900">
            Response note
            <span className="text-red-500 font-bold">*</span>
        </label>
        <textarea
            id={noteId}
            value={note}
            onChange={event => {
                setNote(event.target.value);
                if (noteError) setNoteError('');
            }}
            rows={3}
            maxLength={1000}
            required
            disabled={busy}
            aria-invalid={Boolean(noteError)}
            aria-describedby={noteError ? 'coordinator-decision-note-error' : undefined}
            className={noteError ? 'border-red-500 bg-red-50/20' : ''}
        />
        {noteError && (
            <p id="coordinator-decision-note-error" role="alert" className="flex items-center gap-1.5 text-xs text-red-600 font-medium mt-1">
                <AlertCircle className="size-3.5 shrink-0 text-red-600" aria-hidden="true" />
                <span>{noteError}</span>
            </p>
        )}
        {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
        <div className="student-overview-links">
            <Button type="submit" value="REJECTED" variant="outline" disabled={busy}>{rejectLabel}</Button>
            <Button type="submit" value={approveValue} disabled={busy}>{approveLabel}</Button>
        </div>
    </form>;
}
