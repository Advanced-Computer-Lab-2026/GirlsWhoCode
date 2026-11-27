import { useState } from 'react';
import { FilePlus2, FilePen, Loader2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { createAdvisingDraft } from '../../api/studentFeatures.js';

export function AdvisingDraftAction({ studentId, termId, scheduleStatus, schedule, missing, preferencesStatus, preferences, onCreated, compact = false }) {
    const [pending, setPending] = useState(false);
    const [error, setError] = useState('');

    async function handleCreate() {
        setPending(true);
        setError('');
        try {
            await createAdvisingDraft(studentId, termId);
            onCreated();
        } catch (failure) {
            const code = failure.response?.data?.error?.code;
            if (code === 'SCHEDULE_ALREADY_EXISTS') {
                setError('A schedule already exists. Refresh to view it.');
            } else {
                setError(failure.response?.data?.error?.message || 'Could not create the draft. Please try again.');
            }
        } finally {
            setPending(false);
        }
    }

    if (compact) return <div className="so-draft-action">
        {error && <p className="so-error" role="alert">{error}</p>}
        {preferencesStatus === 'error' && <p className="so-error" role="alert">Preferences could not be loaded. Please reload before proceeding.</p>}
        {missing && <Button type="button" onClick={handleCreate} disabled={!studentId || !termId || pending || preferencesStatus !== 'success'} className="so-create-button">
            {pending ? <Loader2 className="size-4 animate-spin" /> : null}
            {pending ? 'Creating draft…' : 'Create Open Draft'}
            {!pending && <span aria-hidden="true"></span>}
        </Button>}
        {scheduleStatus === 'success' && schedule?.state === 'DRAFT' && <span className="so-draft-ready" role="status" style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '10px 14px', borderRadius: '999px', background: '#eae2d5', color: '#70513b', fontSize: '14px', fontWeight: 600, whiteSpace: 'nowrap' }}><FilePen className="size-4" aria-hidden="true" />Open Draft</span>}
        {error && <Button type="button" variant="outline" size="sm" onClick={onCreated}>Refresh schedule</Button>}
    </div>;

    return (
        <Card className="p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
                <div className="space-y-1">
                    <h2 className="text-base font-semibold text-foreground">Advising Draft</h2>
                    <p className="text-xs text-muted-foreground">Create an empty schedule for the selected student and academic term.</p>
                </div>
                {schedule && <Badge variant="secondary">{schedule.state?.replaceAll('_', ' ')}</Badge>}
            </div>
            {preferencesStatus === 'loading' && <p role="status" className="text-sm text-muted-foreground">Loading submitted preferences…</p>}
            {preferencesStatus === 'error' && <p className="text-sm text-destructive" role="alert">Preferences could not be loaded. Review them before proceeding or reload the page.</p>}
            {preferencesStatus === 'success' && (
                <div className="rounded-lg border border-border/60 bg-muted/20 p-3 text-sm">
                    {preferences?.preferences ? (
                        <div className="space-y-1 text-muted-foreground">
                            <p className="font-medium text-foreground">Submitted preferences</p>
                            <p>Preferred days: {preferences.preferences.preferredDays?.join(', ') || 'None'}</p>
                            <p>Avoided days: {preferences.preferences.avoidedDays?.join(', ') || 'None'}</p>
                            <p>Days off: {preferences.preferences.desiredDaysOff?.join(', ') || 'None'}</p>
                            {preferences.preferences.note && <p>Student note: {preferences.preferences.note}</p>}
                            <p>See the <strong className="text-foreground">Preferences</strong> tab for the full details and priorities. Day numbers use the system's weekday convention.</p>
                        </div>
                    ) : <p className="text-muted-foreground">No submitted preferences for this term. You can still create a draft.</p>}
                </div>
            )}
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            {missing && (
                <Button type="button" onClick={handleCreate} disabled={!studentId || !termId || pending || preferencesStatus === 'loading'} className="gap-2">
                    {pending ? <Loader2 className="size-4 animate-spin" /> : <FilePlus2 className="size-4" />}
                    {pending ? 'Creating draft…' : 'Create Draft Schedule'}
                </Button>
            )}
            {scheduleStatus === 'success' && schedule?.state === 'DRAFT' && <p role="status" className="text-sm text-muted-foreground">The draft is open. Continue building the schedule using the other scheduling features as they become available.</p>}
            {error && <Button type="button" variant="outline" size="sm" onClick={onCreated}><RefreshCw className="size-4" /> Refresh schedule</Button>}
        </Card>
    );
}
