import { Info } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import PageLoadingFallback from '@/components/shared/PageLoadingFallback.jsx';

function val(v) {
    return v === null || v === undefined || v === '' ? 'Not available' : String(v);
}

function statusLabel(s) {
    if (!s) return 'Not available';
    return String(s)
        .trim()
        .split(/[_\s]+/)
        .filter(Boolean)
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
        .join(' ');
}

export function RegisteredCoursesSection({
    history,
    loading = false,
    error = false,
    onRetry,
}) {
    if (loading) {
        return (
            <div className="rounded-xl border border-border bg-card p-12">
                <PageLoadingFallback />
            </div>
        );
    }

    if (error) {
        return (
            <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-5 space-y-2">
                <p className="text-sm font-medium text-destructive">Unable to load registered courses.</p>
                {onRetry && (
                    <Button type="button" variant="outline" size="sm" onClick={onRetry}>
                        Try again
                    </Button>
                )}
            </div>
        );
    }

    if (!history) return null;

    const isScheduleInRevision = history.scheduleState && history.scheduleState !== 'PROCESSED';
    const activeTerm = history.activeTerm || history.availableTerms?.find((t) => t.id === history.selectedTermId);

    return (
        <Card className="p-6 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                <div>
                    <h2 className="text-base font-semibold">
                        {activeTerm
                            ? `Currently Registered Courses — ${activeTerm.academicYear} (${statusLabel(activeTerm.season)})`
                            : 'Currently Registered Courses'}
                    </h2>
                    <p className="text-xs text-muted-foreground mt-0.5">
                        Active enrolled courses from the student's processed advising schedule.
                    </p>
                </div>
                {history.currentCourses?.length > 0 && (
                    <Badge variant="outline" className="border-primary/20 bg-primary/10 text-primary font-semibold">
                        {history.currentCourses.length} Registered
                    </Badge>
                )}
            </div>

            {isScheduleInRevision ? (
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 space-y-1.5 text-sm">
                    <div className="flex items-center justify-between">
                        <span className="font-semibold text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
                            <Info className="size-4 shrink-0" />
                            Advising Schedule Under Revision
                        </span>
                        <Badge variant="outline" className="border-amber-500/30 bg-amber-500/20 text-amber-800 dark:text-amber-200 text-xs font-semibold">
                            {statusLabel(history.scheduleState)}
                        </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                        {history.currentCoursesNote}
                    </p>
                </div>
            ) : history.currentCoursesNote ? (
                <div className="rounded-lg bg-muted/40 p-4 text-sm text-muted-foreground flex items-center gap-2">
                    <Info className="size-4 shrink-0 text-muted-foreground" />
                    <span>{history.currentCoursesNote}</span>
                </div>
            ) : !history.currentCourses?.length ? (
                <div className="rounded-lg bg-muted/30 p-6 text-center text-sm text-muted-foreground">
                    No active registered courses found for the current term.
                </div>
            ) : (
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead>
                            <tr className="border-b border-border text-xs text-muted-foreground uppercase">
                                <th className="pb-3 pr-4 font-semibold">Code</th>
                                <th className="pb-3 pr-4 font-semibold">Course Title</th>
                                <th className="pb-3 pr-4 font-semibold text-center">Credit Hours</th>
                                <th className="pb-3 pr-4 font-semibold">Type</th>
                                <th className="pb-3 font-semibold">Status</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border/60">
                            {history.currentCourses.map((c) => (
                                <tr key={c.courseCode} className="hover:bg-muted/30 transition-colors">
                                    <td className="py-3 pr-4 font-mono font-medium text-primary">{val(c.courseCode)}</td>
                                    <td className="py-3 pr-4 font-medium">{val(c.name)}</td>
                                    <td className="py-3 pr-4 text-center font-mono">{val(c.creditHours)} Cr</td>
                                    <td className="py-3 pr-4 text-muted-foreground">{statusLabel(c.courseType?.toLowerCase())}</td>
                                    <td className="py-3">
                                        <Badge variant="outline" className="border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 font-medium">
                                            Enrolled
                                        </Badge>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </Card>
    );
}
