import { useState } from 'react';
import { CheckCircle2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { getStudentSchedule } from '../../api/studentFeatures.js';

// Requirement 74: course/slot mutation APIs already persist every successful
// change. Re-read the server's persisted DRAFT to verify it can be resumed;
// never overwrite the draft with a potentially stale frontend snapshot.
export function DraftPersistencePanel({ studentId, termId, onVerified }) {
    const [pending, setPending] = useState(false);
    const [feedback, setFeedback] = useState(null);

    async function verifySavedDraft() {
        if (pending) return;
        setPending(true);
        setFeedback(null);
        try {
            const result = await getStudentSchedule(studentId, termId);
            const saved = result?.schedule;
            if (!saved || saved.scheduleType !== 'ADVISING' || saved.state !== 'DRAFT') {
                setFeedback({ type: 'error', message: 'No editable advising draft was returned. Reload the student schedule.' });
                return;
            }
            const count = saved.courses?.length ?? 0;
            setFeedback({
                type: 'success',
                message: `Verified the saved draft on the server (${count} selected course${count === 1 ? '' : 's'}). You can leave this page and reopen the same student and term later.`,
            });
            onVerified?.();
        } catch (error) {
            setFeedback({ type: 'error', message: error?.response?.data?.error?.message || 'Could not verify the saved draft. Please retry.' });
        } finally {
            setPending(false);
        }
    }

    return (
        <Card className="mai-review-panel space-y-3 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                    <h2 className="text-base font-semibold">Draft progress</h2>
                    <p className="text-sm text-muted-foreground">
                        Successful course and slot changes are saved automatically. An incomplete draft can be reopened and edited later; no validation or processing is required to keep it.
                    </p>
                </div>
                <Button type="button" variant="outline" size="sm" onClick={verifySavedDraft} disabled={pending || !studentId || !termId}>
                    <RefreshCw className={`mr-2 size-4 ${pending ? 'animate-spin' : ''}`} />
                    {pending ? 'Checking saved draft…' : 'Verify saved draft'}
                </Button>
            </div>
            {feedback && (
                <p role={feedback.type === 'error' ? 'alert' : 'status'} className={feedback.type === 'error'
                    ? 'text-sm text-destructive'
                    : 'flex items-start gap-2 text-sm text-emerald-700 dark:text-emerald-400'}>
                    {feedback.type === 'success' && <CheckCircle2 className="mt-0.5 size-4 shrink-0" />}
                    {feedback.message}
                </p>
            )}
        </Card>
    );
}
