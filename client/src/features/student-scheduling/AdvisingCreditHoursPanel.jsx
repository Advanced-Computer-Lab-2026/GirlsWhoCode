import { SkeletonLine } from '@/components/shared/ApprovedSkeletons.jsx';
import { useEffect, useState } from 'react';
import { AlertCircle, Calculator } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { getAdvisingCreditHours } from '../../api/studentFeatures.js';

export function AdvisingCreditHoursPanel({ studentId, termId, scheduleStatus, refreshKey }) {
    const [result, setResult] = useState({ status: 'loading', data: null, error: '' });
    const [retry, setRetry] = useState(0);

    useEffect(() => {
        if (!studentId || !termId || scheduleStatus === 'loading') return undefined;
        const controller = new AbortController();
        getAdvisingCreditHours(studentId, termId, { signal: controller.signal })
            .then((data) => {
                if (!controller.signal.aborted) setResult({ status: 'success', data, error: '' });
            })
            .catch((error) => {
                if (!controller.signal.aborted) setResult({
                    status: 'error', data: null,
                    error: error.response?.data?.error?.message || 'Unable to load credit-hour summary.',
                    code: error.response?.data?.error?.code,
                });
            });
        return () => controller.abort();
    }, [studentId, termId, scheduleStatus, refreshKey, retry]);

    const { data } = result;
    return (
        <Card className="space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-3">
                <div className="flex items-center gap-2">
                    <Calculator className="size-4 text-primary" />
                    <h2 className="text-base font-semibold">Advising Credit Hours</h2>
                </div>
                {result.status === 'error' && result.code !== 'ADVISING_DRAFT_REQUIRED' && (
                    <Button type="button" variant="outline" size="sm" onClick={() => setRetry((value) => value + 1)}>
                        Try again
                    </Button>
                )}
            </div>
            {result.status === 'loading' && <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" role="status" aria-busy="true" aria-label="Loading credit-hour summary">{['Selected', 'Allowed', 'Extra', 'Remaining'].map(label => <div key={label} className="space-y-2 rounded-lg border border-border/60 bg-muted/20 p-3"><span className="text-xs font-medium text-muted-foreground">{label} Hours</span><SkeletonLine width="4ch" height={28} /></div>)}</div>}
            {result.status === 'error' && (
                <div role={result.code === 'ADVISING_DRAFT_REQUIRED' ? 'status' : 'alert'} className="flex items-start gap-2 text-sm text-muted-foreground">
                    <AlertCircle className="mt-0.5 size-4 shrink-0" />{result.error}
                </div>
            )}
            {result.status === 'success' && data && (
                <>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                        {[
                            { label: 'Selected', value: data.selectedHours },
                            { label: 'Allowed', value: data.allowedHours },
                            { label: 'Extra', value: data.extraHours },
                            { label: 'Remaining', value: data.remainingHours },
                        ].map(({ label, value }) => (
                            <div key={label} className="space-y-1 rounded-lg border border-border/60 bg-muted/20 p-3">
                                <span className="text-xs font-medium text-muted-foreground">{label} Hours</span>
                                <p className="text-2xl font-semibold text-foreground tabular-nums">{value}</p>
                            </div>
                        ))}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        {data.probation && <Badge variant="outline">Probation allowance</Badge>}
                        {data.extraHours > 0 && <Badge variant="destructive">Over standard allowance</Badge>}
                    </div>
                    <p className="text-xs text-muted-foreground">
                        Extra hours are selected hours above the standard allowance; they are not automatically approved.
                        The summary reflects the saved schedule.
                    </p>
                </>
            )}
        </Card>
    );
}
