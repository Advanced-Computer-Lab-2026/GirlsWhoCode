import { Button } from '@/components/ui/button';
import PageLoadingFallback from '@/components/shared/PageLoadingFallback.jsx';

function val(v) {
    return v === null || v === undefined || v === '' ? 'Not available' : String(v);
}

function termLabel(term) {
    if (!term) return 'Not available';
    return `${term.academicYear} ${term.season.charAt(0) + term.season.slice(1).toLowerCase()}`;
}

function GradeBadge({ grade, isTransfer }) {
    const g = String(grade ?? '').toUpperCase();
    if (g === 'TR' || isTransfer) {
        return (
            <span
                className="inline-flex items-center gap-1 rounded-md border border-sky-500/30 bg-sky-500/15 px-2 py-0.5 text-xs font-semibold text-sky-700 dark:text-sky-400"
                title="Transfer credit from prior accredited study"
            >
                TR · Transfer
            </span>
        );
    }
    if (!grade) return <span className="text-muted-foreground">—</span>;
    let colorClass = 'bg-muted text-muted-foreground border-border';
    if (g.startsWith('A')) {
        colorClass = 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30';
    } else if (g.startsWith('B')) {
        colorClass = 'bg-blue-500/15 text-blue-700 dark:text-blue-400 border-blue-500/30';
    } else if (g.startsWith('C')) {
        colorClass = 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30';
    } else if (g.startsWith('D')) {
        colorClass = 'bg-orange-500/15 text-orange-700 dark:text-orange-400 border-orange-500/30';
    } else if (g.startsWith('F')) {
        colorClass = 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30';
    }
    return (
        <span className={`inline-flex items-center justify-center rounded-md border px-2 py-0.5 font-mono text-xs font-bold ${colorClass}`}>
            {g}
        </span>
    );
}

export function CompletedCoursesSection({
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
                <p className="text-sm font-medium text-destructive">Unable to load completed courses.</p>
                {onRetry && (
                    <Button type="button" variant="outline" size="sm" onClick={onRetry}>
                        Try again
                    </Button>
                )}
            </div>
        );
    }

    if (!history) return null;

    const completedCourses = history.completedCourses ?? [];

    return (
        <div className="rounded-xl border border-border bg-card p-6 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                <div>
                    <h2 className="text-base font-semibold">Completed Courses History</h2>
                    <p className="text-xs text-muted-foreground mt-0.5">
                        Official graded courses successfully completed across previous academic terms.
                    </p>
                </div>
                <span className="rounded-full bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    {completedCourses.length} Courses Completed
                </span>
            </div>

            {!completedCourses.length ? (
                <div className="rounded-lg bg-muted/30 p-6 text-center text-sm text-muted-foreground">
                    No completed courses on record.
                </div>
            ) : (
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead>
                            <tr className="border-b border-border text-xs text-muted-foreground uppercase">
                                <th className="pb-3 pr-4 font-semibold">Code</th>
                                <th className="pb-3 pr-4 font-semibold">Course Title</th>
                                <th className="pb-3 pr-4 font-semibold text-center">Credits</th>
                                <th className="pb-3 pr-4 font-semibold text-center">Grade</th>
                                <th className="pb-3 font-semibold">Term Completed</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border/60">
                            {completedCourses.map((c, i) => (
                                <tr key={`${c.courseCode}-${i}`} className="hover:bg-muted/30 transition-colors">
                                    <td className="py-2.5 pr-4 font-mono font-medium text-foreground">{val(c.courseCode)}</td>
                                    <td className="py-2.5 pr-4 text-foreground">{val(c.name)}</td>
                                    <td className="py-2.5 pr-4 text-center font-mono text-muted-foreground">{val(c.creditHours)}</td>
                                    <td className="py-2.5 pr-4 text-center">
                                        <GradeBadge grade={c.grade} isTransfer={c.isTransferCredit} />
                                    </td>
                                    <td className="py-2.5 text-muted-foreground text-xs font-medium">{termLabel(c.term)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}
